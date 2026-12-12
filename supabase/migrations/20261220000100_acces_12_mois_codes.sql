-- =============================================================================
-- BRVM PILOT — Migration 19 : accès de 12 mois, un code = un compte,
-- validation automatique dès que la boutique confirme la vente
-- -----------------------------------------------------------------------------
-- * Plus d'accès « sans limite de durée » : un achat sur la boutique donne
--   12 mois d'accès ; l'administrateur accorde de 1 à 12 mois. Un nouvel achat
--   (ou une nouvelle validation) prolonge l'accès en cours.
-- * Le code d'achat (numéro de commande reçu par e-mail) est comparé sans tenir
--   compte des majuscules, espaces, tirets et soulignés : « sal_abc12 »,
--   « SALABC12 » et « SAL-ABC12 » désignent la même commande.
-- * Un même code n'active qu'UN seul compte, quel que soit le chemin
--   (activation automatique ou validation par l'administrateur).
-- * Un code saisi avant que la boutique ne confirme la vente reste « en attente » :
--   dès que la notification signée de la boutique arrive, l'accès est activé
--   automatiquement. L'administrateur peut toujours valider lui-même.
-- * Rappels avant l'échéance (30, 7 et 1 jour) puis à l'expiration.
-- =============================================================================

-- Clé de comparaison d'un code d'achat (lettres et chiffres, en majuscules)
create or replace function public.purchase_code_key(p_code text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), '');
$$;
grant execute on function public.purchase_code_key(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Achats de la boutique : identifiant tel que fourni par la boutique, clé unique
-- ---------------------------------------------------------------------------
alter table public.store_purchases drop constraint store_purchases_sale_id_check;
alter table public.store_purchases add constraint store_purchases_sale_id_check check (sale_id ~ '^[A-Za-z0-9_-]{4,80}$');
alter table public.store_purchases add column code_key text generated always as (public.purchase_code_key(sale_id)) stored;
create unique index store_purchases_code_key_idx on public.store_purchases (code_key);

-- Paiements : un même code (ou une même référence de transaction) ne sert qu'une fois
alter table public.payments add column code_key text generated always as (public.purchase_code_key(provider_reference)) stored;
create unique index payments_code_key_once_idx on public.payments (code_key)
  where code_key is not null and status in ('en_attente', 'reussi');

-- Journal des notifications : description du contenu non reconnu (noms des champs
-- et types uniquement, jamais de valeurs personnelles), pour corriger la lecture
alter table public.store_pulse_deliveries add column detail text check (detail is null or char_length(detail) <= 600);

-- Rappels d'échéance déjà envoyés pour un accès (30, 7, 1 jour ; 0 = expiré)
alter table public.subscriptions add column reminder_stage smallint check (reminder_stage is null or reminder_stage in (30, 7, 1, 0));

-- Offres payantes : accès de 12 mois, à renouveler
update public.subscription_plans set billing_period = 'annuel' where code in ('premium', 'expert');

-- Plus d'accès sans limite de durée : 12 mois à partir du début (au moins 30 jours de préavis)
update public.subscriptions
  set ends_at = greatest(starts_at + interval '12 months', now() + interval '30 days')
  where status = 'active' and ends_at is null;

-- ---------------------------------------------------------------------------
-- Activation d'un achat confirmé par la boutique : 12 mois, prolongation
-- ---------------------------------------------------------------------------
create or replace function public.grant_store_purchase(p_purchase_id uuid, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.store_purchases%rowtype;
  v_bought public.subscription_plans%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_current text;
  v_from timestamptz;
  v_end timestamptz;
  v_payment uuid;
  v_sub uuid;
begin
  select * into v_p from public.store_purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Achat introuvable' using errcode = 'P0002';
  end if;
  if v_p.user_id is not null then
    if v_p.user_id = p_user_id then
      return v_p.subscription_id;
    end if;
    raise exception 'Cet achat a déjà activé un autre compte' using errcode = '23505';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and not suspended) then
    raise exception 'Compte introuvable ou suspendu' using errcode = 'P0002';
  end if;
  -- Le même code, déjà en attente ou validé pour un autre compte
  if exists (select 1 from public.payments
             where code_key = v_p.code_key and user_id <> p_user_id and status in ('en_attente', 'reussi')) then
    raise exception 'Ce code a déjà été utilisé par un autre compte' using errcode = '23505';
  end if;
  select * into v_bought from public.subscription_plans where code = v_p.plan_code;
  v_plan := v_bought;

  -- Une demande en attente devient sans objet (elle porte peut-être ce même code)
  update public.payments set status = 'annule'
    where id in (select payment_id from public.subscriptions where user_id = p_user_id and status = 'en_attente')
      and status = 'en_attente';
  update public.subscriptions set status = 'annulee' where user_id = p_user_id and status = 'en_attente';

  -- L'Accompagnement inclut Premium : un achat Premium le prolonge sans le rétrograder
  select sp.code into v_current
  from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
  where s.user_id = p_user_id and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
  order by (sp.code = 'expert') desc limit 1;
  if v_current = 'expert' and v_bought.code = 'premium' then
    select * into v_plan from public.subscription_plans where code = 'expert';
  end if;

  -- Un nouvel achat prolonge l'accès en cours
  select greatest(now(), coalesce(max(ends_at), now())) into v_from
  from public.subscriptions where user_id = p_user_id and status = 'active';
  v_end := v_from + interval '12 months';

  insert into public.payments (user_id, purpose, amount_fcfa, provider, provider_reference, status, confirmed_via, confirmed_at, metadata)
  values (p_user_id, 'abonnement', v_bought.price_fcfa, 'lien_externe', v_p.sale_id, 'reussi',
          case when v_p.source = 'notification_boutique' then 'webhook_verifie' else 'api_verifiee' end, now(),
          jsonb_build_object('boutique', 'chariow', 'produit', v_p.store_product_id, 'montant_boutique', v_p.amount,
                             'devise_boutique', v_p.currency, 'source', v_p.source, 'mois', 12))
  returning id into v_payment;

  update public.subscriptions set status = 'expiree' where user_id = p_user_id and status = 'active';
  insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, payment_id)
  values (p_user_id, v_plan.id, 'active', now(), v_end, 'paiement_verifie', v_payment)
  returning id into v_sub;

  update public.store_purchases set user_id = p_user_id, subscription_id = v_sub, claimed_at = now() where id = v_p.id;

  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, 'systeme', 'Votre accès ' || v_plan.name || ' est actif',
          'Merci pour votre achat ! Il a été confirmé par la boutique : votre accès est actif jusqu''au '
            || to_char(v_end, 'DD/MM/YYYY') || ' (12 mois).',
          '/profil/abonnement');
  return v_sub;
end;
$$;

-- Rattache un achat de la boutique au compte dont le paiement (même code) a déjà été validé
create or replace function public.link_purchase_to_validated_payment(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_user uuid;
  v_sub uuid;
begin
  select code_key into v_key from public.store_purchases where id = p_purchase_id and user_id is null;
  if v_key is null then
    return null;
  end if;
  select p.user_id, s.id into v_user, v_sub
  from public.payments p left join public.subscriptions s on s.payment_id = p.id
  where p.code_key = v_key and p.status = 'reussi'
  order by p.created_at limit 1;
  if v_user is not null then
    update public.store_purchases set user_id = v_user, subscription_id = v_sub, claimed_at = now() where id = p_purchase_id;
  end if;
  return v_user;
end;
$$;

-- Code saisi par un membre, vente confirmée (API de la boutique ou notification signée)
create or replace function public.claim_store_sale(
  p_user_id uuid, p_sale_id text, p_product_id text, p_email text,
  p_amount numeric default null, p_currency text default null, p_sold_at timestamptz default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_id uuid;
  v_owner uuid;
begin
  select code into v_plan from public.subscription_plans where store_product_id = p_product_id and price_fcfa > 0;
  if v_plan is null then
    raise exception 'Produit non associé à une offre' using errcode = 'P0002';
  end if;
  insert into public.store_purchases (sale_id, store_product_id, plan_code, customer_email, amount, currency, sold_at, source)
  values (p_sale_id, p_product_id, v_plan, nullif(lower(btrim(coalesce(p_email, ''))), ''), p_amount, upper(p_currency), p_sold_at, 'code_membre')
  on conflict do nothing;
  select id into v_id from public.store_purchases where code_key = public.purchase_code_key(p_sale_id);
  -- Déjà validé par l'administrateur : l'achat est rattaché à ce compte-là
  v_owner := public.link_purchase_to_validated_payment(v_id);
  if v_owner is not null and v_owner <> p_user_id then
    raise exception 'Cet achat a déjà activé un autre compte' using errcode = '23505';
  end if;
  return public.grant_store_purchase(v_id, p_user_id);
end;
$$;

-- Vente notifiée par la boutique (signature vérifiée par le serveur)
create or replace function public.record_store_sale(
  p_sale_id text, p_product_id text, p_email text,
  p_amount numeric default null, p_currency text default null, p_sold_at timestamptz default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_purchase public.store_purchases%rowtype;
  v_user uuid;
begin
  select code into v_plan from public.subscription_plans where store_product_id = p_product_id and price_fcfa > 0;
  if v_plan is null then
    return 'produit_ignore';
  end if;
  insert into public.store_purchases (sale_id, store_product_id, plan_code, customer_email, amount, currency, sold_at, source)
  values (p_sale_id, p_product_id, v_plan, v_email, p_amount, upper(p_currency), p_sold_at, 'notification_boutique')
  on conflict do nothing;
  select * into v_purchase from public.store_purchases where code_key = public.purchase_code_key(p_sale_id);
  if v_purchase.user_id is not null then
    return 'deja_active';
  end if;
  -- Code déjà validé par l'administrateur
  if public.link_purchase_to_validated_payment(v_purchase.id) is not null then
    return 'deja_active';
  end if;
  -- Code saisi par un membre avant la confirmation de la boutique : activation automatique
  select p.user_id into v_user
  from public.payments p join public.subscriptions s on s.payment_id = p.id
  where p.code_key = v_purchase.code_key and p.status = 'en_attente' and s.status = 'en_attente'
  order by p.created_at limit 1;
  if v_user is not null then
    perform public.grant_store_purchase(v_purchase.id, v_user);
    return 'active_par_code';
  end if;
  if v_email is null then
    return 'en_attente_code';
  end if;
  -- Seul un compte créé avant l'achat est activé à partir de l'adresse e-mail
  select id into v_user from public.profiles
  where lower(email) = v_email and not suspended
    and created_at <= coalesce(v_purchase.sold_at, now())
  limit 1;
  if v_user is null then
    return 'en_attente_code';
  end if;
  perform public.grant_store_purchase(v_purchase.id, v_user);
  return 'active';
end;
$$;

-- ---------------------------------------------------------------------------
-- Demande d'activation par un membre : le code ne doit servir qu'à un compte
-- ---------------------------------------------------------------------------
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
  v_key text := public.purchase_code_key(p_reference);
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
  if char_length(v_ref) < 4 or char_length(v_ref) > 120 or v_key is null or char_length(v_key) < 4 then
    raise exception 'Référence de transaction invalide' using errcode = '22023';
  end if;
  if exists (select 1 from public.store_purchases where code_key = v_key and user_id is not null and user_id <> v_user)
     or exists (select 1 from public.payments where code_key = v_key and user_id <> v_user and status in ('en_attente', 'reussi')) then
    raise exception 'Ce code a déjà été utilisé par un autre compte' using errcode = 'BP001';
  end if;
  if exists (select 1 from public.store_purchases where code_key = v_key and user_id = v_user)
     or exists (select 1 from public.payments where code_key = v_key and user_id = v_user and status = 'reussi') then
    raise exception 'Ce code a déjà activé votre accès' using errcode = 'BP002';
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

-- ---------------------------------------------------------------------------
-- Validation par l'administrateur : 1 à 12 mois
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_subscription(p_subscription_id uuid, p_approve boolean, p_months integer default 12, p_note text default null)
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
  v_end timestamptz;
  v_key text;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if p_months is null or p_months < 1 or p_months > 12 then
    raise exception 'Durée invalide (1 à 12 mois)' using errcode = '22023';
  end if;
  select * into v_sub from public.subscriptions where id = p_subscription_id and status = 'en_attente' for update;
  if not found then
    raise exception 'Demande introuvable ou déjà traitée' using errcode = 'P0002';
  end if;
  select name into v_plan_name from public.subscription_plans where id = v_sub.plan_id;
  select code_key into v_key from public.payments where id = v_sub.payment_id;

  if p_approve then
    if exists (select 1 from public.store_purchases where code_key = v_key and user_id is not null and user_id <> v_sub.user_id) then
      raise exception 'Ce code a déjà activé un autre compte' using errcode = '23505';
    end if;
    -- Prolonge un accès encore actif plutôt que de le chevaucher
    select greatest(now(), coalesce(max(ends_at), now())) into v_start
    from public.subscriptions where user_id = v_sub.user_id and status = 'active';
    update public.subscriptions set status = 'expiree' where user_id = v_sub.user_id and status = 'active';
    v_end := v_start + make_interval(months => p_months);

    update public.payments
      set status = 'reussi', confirmed_via = 'validation_admin', confirmed_by = v_admin, confirmed_at = now(),
          metadata = metadata || jsonb_build_object('note_admin', p_note, 'mois', p_months)
      where id = v_sub.payment_id;
    update public.subscriptions
      set status = 'active', starts_at = now(), ends_at = v_end, granted_by = v_admin
      where id = v_sub.id;
    -- Achat déjà notifié par la boutique : il est rattaché à ce compte
    update public.store_purchases set user_id = v_sub.user_id, subscription_id = v_sub.id, claimed_at = now()
      where code_key = v_key and user_id is null;
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_sub.user_id, 'systeme', 'Votre accès ' || v_plan_name || ' est actif',
            'Merci ! Votre achat a été vérifié. Accès valable jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || '.',
            '/profil/abonnement');
  else
    update public.payments set status = 'echoue', metadata = metadata || jsonb_build_object('note_admin', p_note)
      where id = v_sub.payment_id;
    update public.subscriptions set status = 'annulee' where id = v_sub.id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_sub.user_id, 'systeme', 'Demande d''activation non validée',
            coalesce(nullif(btrim(p_note), ''), 'Le code d''achat déclaré n''a pas pu être vérifié.')
              || ' Contactez-nous si vous pensez qu''il s''agit d''une erreur.', '/profil/abonnement');
  end if;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values (v_admin, case when p_approve then 'abonnement_valide' else 'abonnement_refuse' end, 'subscription', v_sub.id::text,
          jsonb_build_object('mois', p_months, 'note', p_note));
end;
$$;

-- Activation directe par un administrateur : 1 à 12 mois
create or replace function public.admin_grant_subscription(p_user_id uuid, p_plan_code text, p_months integer, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_plan public.subscription_plans%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_sub uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if p_months is null or p_months < 1 or p_months > 12 then
    raise exception 'Durée invalide (1 à 12 mois)' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'Note trop longue' using errcode = '22023';
  end if;
  select * into v_plan from public.subscription_plans where code = p_plan_code and price_fcfa > 0;
  if not found then
    raise exception 'Offre introuvable' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and not suspended) then
    raise exception 'Compte introuvable ou suspendu' using errcode = 'P0002';
  end if;

  select greatest(now(), coalesce(max(ends_at), now())) into v_start
  from public.subscriptions where user_id = p_user_id and status = 'active';
  update public.subscriptions set status = 'expiree' where user_id = p_user_id and status = 'active';
  update public.payments set status = 'annule'
    where id in (select payment_id from public.subscriptions where user_id = p_user_id and status = 'en_attente') and status = 'en_attente';
  update public.subscriptions set status = 'annulee' where user_id = p_user_id and status = 'en_attente';
  v_end := v_start + make_interval(months => p_months);

  insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, granted_by)
  values (p_user_id, v_plan.id, 'active', now(), v_end, 'validation_admin', v_admin)
  returning id into v_sub;

  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, 'systeme', 'Votre accès ' || v_plan.name || ' est actif',
          'Votre accès a été activé par l''équipe BRVM PILOT. Accès valable jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || '.',
          '/profil/abonnement');

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values (v_admin, 'abonnement_attribue', 'profile', p_user_id::text,
          jsonb_build_object('offre', v_plan.code, 'mois', p_months, 'note', v_note));
  return v_sub;
end;
$$;

-- ---------------------------------------------------------------------------
-- Échéances : rappels avant la fin, puis expiration (tâche du matin)
-- ---------------------------------------------------------------------------
create or replace function public.subscription_reminders()
returns table (user_id uuid, stage smallint, ends_at timestamptz, plan_name text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select s.id, s.user_id, s.ends_at, sp.name as plan_name,
           case when s.ends_at <= now() + interval '1 day' then 1::smallint
                when s.ends_at <= now() + interval '7 days' then 7::smallint
                else 30::smallint end as stage
    from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
    where s.status = 'active' and s.ends_at is not null
      and s.ends_at > now() and s.ends_at <= now() + interval '30 days'
      -- Aucun rappel si un autre accès prend le relais
      and not exists (select 1 from public.subscriptions o
                      where o.user_id = s.user_id and o.id <> s.id and o.status = 'active'
                        and (o.ends_at is null or o.ends_at > s.ends_at))
  ), sent as (
    update public.subscriptions s set reminder_stage = d.stage
    from due d
    where s.id = d.id and (s.reminder_stage is null or s.reminder_stage > d.stage)
    returning s.user_id, d.stage, s.ends_at, d.plan_name
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, link)
    select x.user_id, 'systeme',
           case x.stage when 1 then 'Votre accès ' || x.plan_name || ' se termine demain'
                        else 'Votre accès ' || x.plan_name || ' se termine dans ' || x.stage || ' jours' end,
           'Il reste actif jusqu''au ' || to_char(x.ends_at, 'DD/MM/YYYY')
             || '. Renouvelez-le pour garder l''Académie complète et toutes les fonctionnalités Premium.',
           '/profil/abonnement'
    from sent x
    returning 1
  )
  select x.user_id, x.stage, x.ends_at, x.plan_name from sent x;
$$;
revoke all on function public.subscription_reminders() from public, anon, authenticated;
grant execute on function public.subscription_reminders() to service_role;

drop function public.expire_subscriptions();
create function public.expire_subscriptions()
returns table (user_id uuid, plan_name text)
language sql
security definer
set search_path = ''
as $$
  with expired as (
    update public.subscriptions s set status = 'expiree', reminder_stage = 0
    where s.status = 'active' and s.ends_at is not null and s.ends_at <= now()
    returning s.user_id, s.plan_id
  ), alone as (
    -- Prévenu seulement si aucun autre accès n'est encore actif
    select distinct on (e.user_id) e.user_id, sp.name as plan_name
    from expired e join public.subscription_plans sp on sp.id = e.plan_id
    where not exists (select 1 from public.subscriptions o
                      where o.user_id = e.user_id and o.status = 'active' and (o.ends_at is null or o.ends_at > now()))
    order by e.user_id
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, link)
    select a.user_id, 'systeme', 'Votre accès ' || a.plan_name || ' est arrivé à échéance',
           'Merci pour ces mois passés ensemble ! Renouvelez votre accès pour retrouver l''Académie complète et '
             || 'toutes les fonctionnalités Premium. Votre portefeuille et vos données restent conservés.',
           '/profil/abonnement'
    from alone a
    returning 1
  )
  select a.user_id, a.plan_name from alone a;
$$;
revoke all on function public.expire_subscriptions() from public, anon, authenticated;
grant execute on function public.expire_subscriptions() to service_role;

-- Fonctions internes : rôle serveur uniquement
revoke all on function public.grant_store_purchase(uuid, uuid) from public, anon, authenticated;
revoke all on function public.link_purchase_to_validated_payment(uuid) from public, anon, authenticated;
revoke all on function public.claim_store_sale(uuid, text, text, text, numeric, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_store_sale(text, text, text, numeric, text, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_store_purchase(uuid, uuid) to service_role;
grant execute on function public.link_purchase_to_validated_payment(uuid) to service_role;
grant execute on function public.claim_store_sale(uuid, text, text, text, numeric, text, timestamptz) to service_role;
grant execute on function public.record_store_sale(text, text, text, numeric, text, timestamptz) to service_role;
revoke all on function public.request_subscription(text, text, text) from public, anon;
grant execute on function public.request_subscription(text, text, text) to authenticated;
revoke all on function public.admin_review_subscription(uuid, boolean, integer, text) from public, anon;
grant execute on function public.admin_review_subscription(uuid, boolean, integer, text) to authenticated;
revoke all on function public.admin_grant_subscription(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_grant_subscription(uuid, text, integer, text) to authenticated;
