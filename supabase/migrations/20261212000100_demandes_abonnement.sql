-- =============================================================================
-- BRVM PILOT — Migration 7 : demandes d'abonnement et validation administrateur
-- -----------------------------------------------------------------------------
-- Aucun paiement n'est confirmé automatiquement. L'utilisateur DÉCLARE un
-- paiement effectué via un canal configuré (lien de paiement externe, Mobile
-- Money…) avec sa référence de transaction ; un administrateur vérifie la
-- réception des fonds puis valide ou refuse. Aucune donnée de carte n'est saisie.
-- =============================================================================

create unique index subscriptions_one_pending_idx on public.subscriptions (user_id) where status = 'en_attente';

-- Demande d'abonnement par l'utilisateur
create or replace function public.request_subscription(p_plan_code text, p_method text, p_reference text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan public.subscription_plans%rowtype;
  v_payment uuid;
  v_sub uuid;
  v_ref text := btrim(coalesce(p_reference, ''));
begin
  if v_user is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_user and suspended) then
    raise exception 'Compte suspendu' using errcode = '42501';
  end if;
  select * into v_plan from public.subscription_plans where code = p_plan_code and is_active and price_fcfa > 0;
  if not found then
    raise exception 'Offre indisponible' using errcode = 'P0002';
  end if;
  if p_method not in ('mobile_money', 'lien_externe') then
    raise exception 'Moyen de paiement invalide' using errcode = '22023';
  end if;
  if char_length(v_ref) < 4 or char_length(v_ref) > 120 then
    raise exception 'Référence de transaction invalide' using errcode = '22023';
  end if;
  if exists (select 1 from public.subscriptions where user_id = v_user and status = 'en_attente') then
    raise exception 'Une demande est déjà en cours de vérification' using errcode = '23505';
  end if;

  insert into public.payments (user_id, purpose, amount_fcfa, provider, provider_reference, status, metadata)
  values (v_user, 'abonnement', v_plan.price_fcfa, p_method, v_ref, 'en_attente',
          jsonb_build_object('offre', v_plan.code, 'declare_le', now()))
  returning id into v_payment;

  insert into public.subscriptions (user_id, plan_id, status, source, payment_id)
  values (v_user, v_plan.id, 'en_attente', 'validation_admin', v_payment)
  returning id into v_sub;
  return v_sub;
end;
$$;

-- Annulation par l'utilisateur de sa propre demande en attente
create or replace function public.cancel_subscription_request(p_subscription_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment uuid;
begin
  update public.subscriptions set status = 'annulee'
  where id = p_subscription_id and user_id = (select auth.uid()) and status = 'en_attente'
  returning payment_id into v_payment;
  if not found then
    raise exception 'Demande introuvable' using errcode = 'P0002';
  end if;
  update public.payments set status = 'annule' where id = v_payment and status = 'en_attente';
end;
$$;

-- Validation (ou refus) par un administrateur, après vérification réelle des fonds
create or replace function public.admin_review_subscription(p_subscription_id uuid, p_approve boolean, p_months integer default 1, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.subscriptions%rowtype;
  v_plan_name text;
  v_admin uuid := (select auth.uid());
  v_start timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'Durée invalide' using errcode = '22023';
  end if;
  select * into v_sub from public.subscriptions where id = p_subscription_id and status = 'en_attente' for update;
  if not found then
    raise exception 'Demande introuvable ou déjà traitée' using errcode = 'P0002';
  end if;
  select name into v_plan_name from public.subscription_plans where id = v_sub.plan_id;

  if p_approve then
    -- Prolonge un abonnement encore actif plutôt que de le chevaucher
    select greatest(now(), coalesce(max(ends_at), now())) into v_start
    from public.subscriptions where user_id = v_sub.user_id and status = 'active';
    update public.subscriptions set status = 'expiree' where user_id = v_sub.user_id and status = 'active';

    update public.payments
      set status = 'reussi', confirmed_via = 'validation_admin', confirmed_by = v_admin, confirmed_at = now(),
          metadata = metadata || jsonb_build_object('note_admin', p_note)
      where id = v_sub.payment_id;
    update public.subscriptions
      set status = 'active', starts_at = v_start, ends_at = v_start + make_interval(months => p_months), granted_by = v_admin
      where id = v_sub.id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_sub.user_id, 'systeme', 'Votre abonnement ' || v_plan_name || ' est actif',
            'Merci ! Votre paiement a été vérifié. Accès valable jusqu''au '
              || to_char(v_start + make_interval(months => p_months), 'DD/MM/YYYY') || '.', '/profil/abonnement');
  else
    update public.payments set status = 'echoue', metadata = metadata || jsonb_build_object('note_admin', p_note)
      where id = v_sub.payment_id;
    update public.subscriptions set status = 'annulee' where id = v_sub.id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_sub.user_id, 'systeme', 'Demande d''abonnement non validée',
            coalesce(nullif(btrim(p_note), ''), 'Le paiement déclaré n''a pas pu être vérifié.')
              || ' Contactez-nous si vous pensez qu''il s''agit d''une erreur.', '/profil/abonnement');
  end if;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values (v_admin, case when p_approve then 'abonnement_valide' else 'abonnement_refuse' end, 'subscription', v_sub.id::text,
          jsonb_build_object('mois', p_months, 'note', p_note));
end;
$$;

-- Expiration des abonnements arrivés à échéance (tâche planifiée, rôle service)
create or replace function public.expire_subscriptions()
returns integer
language sql
security definer
set search_path = ''
as $$
  with expired as (
    update public.subscriptions set status = 'expiree'
    where status = 'active' and ends_at is not null and ends_at <= now()
    returning 1
  )
  select count(*)::integer from expired;
$$;

revoke all on function public.request_subscription(text, text, text) from public, anon;
revoke all on function public.cancel_subscription_request(uuid) from public, anon;
revoke all on function public.admin_review_subscription(uuid, boolean, integer, text) from public, anon;
revoke all on function public.expire_subscriptions() from public, anon, authenticated;
grant execute on function public.request_subscription(text, text, text) to authenticated;
grant execute on function public.cancel_subscription_request(uuid) to authenticated;
grant execute on function public.admin_review_subscription(uuid, boolean, integer, text) to authenticated;
grant execute on function public.expire_subscriptions() to service_role;
