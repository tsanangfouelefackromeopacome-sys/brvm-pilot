-- =============================================================================
-- BRVM PILOT — Migration : offre Essentiel (1 500 FCFA pour 12 mois)
-- -----------------------------------------------------------------------------
-- * Nouvelle offre « Essentiel » : Assistant PILOT IA + Vidéos BRVM. Achat sur la
--   boutique Chariow, activation automatique ou par code, comme les autres offres.
-- * Hiérarchie : Gratuit < Essentiel < Premium + e-book < Accompagnement.
--   Premium et Accompagnement incluent tout l'Essentiel.
-- * L'offre est créée DÉSACTIVÉE : l'administrateur colle le lien du produit Chariow
--   (Administration > Paiements), ce qui renseigne l'identifiant du produit, puis
--   coche « Active ». Tant que l'offre n'est pas ouverte, l'assistant et les vidéos
--   restent accessibles à tous les membres, comme avant.
-- * Aucun membre ne perd de jours payés :
--     - un achat Essentiel par un membre Premium ou Accompagnement s'ajoute APRÈS
--       la fin de son accès supérieur ;
--     - un achat Premium ou Accompagnement par un membre Essentiel reporte les
--       jours Essentiel restants après la fin du nouvel accès.
--   Entre Premium et Accompagnement, la règle existante est inchangée.
-- =============================================================================

alter table public.subscription_plans drop constraint subscription_plans_code_check;
alter table public.subscription_plans add constraint subscription_plans_code_check
  check (code in ('gratuit', 'essentiel', 'premium', 'expert'));

alter table public.store_purchases drop constraint store_purchases_plan_code_check;
alter table public.store_purchases add constraint store_purchases_plan_code_check
  check (plan_code in ('essentiel', 'premium', 'expert'));

-- Rang d'une offre (0 = gratuit)
create or replace function public.plan_rank(p_code text)
returns smallint
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_code when 'essentiel' then 1 when 'premium' then 2 when 'expert' then 3 else 0 end::smallint;
$$;
grant execute on function public.plan_rank(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- L'offre et les textes des offres existantes
-- ---------------------------------------------------------------------------
insert into public.subscription_plans
  (code, name, description, price_fcfa, billing_period, is_price_indicative, features, purchase_url, is_active, position, store_product_id)
values
  ('essentiel', 'Essentiel', 'L''assistant PILOT IA et toutes les vidéos BRVM, pour apprendre plus vite.', 1500, 'annuel', false,
   array['Tout le plan Gratuit',
         'Assistant PILOT IA : vos questions sur la BRVM, des réponses claires en quelques secondes',
         'Vidéos BRVM : les vidéos YouTube sur la BRVM classées par thème, à regarder dans l''application',
         'Parcours vidéo pour bien débuter',
         'Guide d''utilisation complet de l''application (PDF)'],
   null, false, 2, null)
on conflict (code) do nothing;

update public.subscription_plans set position = 3 where code = 'premium';
update public.subscription_plans set position = 4 where code = 'expert';
update public.subscription_plans
  set features = array_replace(array_replace(features,
        'Tout le plan Gratuit', 'Tout le plan Essentiel : Assistant PILOT IA et Vidéos BRVM'),
        'Assistant PILOT IA étendu', 'Assistant PILOT IA étendu : plus de questions chaque jour')
  where code = 'premium';

-- ---------------------------------------------------------------------------
-- Accès Essentiel : Essentiel, Premium, Accompagnement, rôle Premium ou administrateur
-- ---------------------------------------------------------------------------
create or replace function public.has_essentiel_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.profiles p
           where p.id = (select auth.uid()) and not p.suspended and p.role in ('premium', 'administrateur'))
      or exists (
           select 1 from public.subscriptions s
           join public.subscription_plans sp on sp.id = s.plan_id
           where s.user_id = (select auth.uid())
             and s.status = 'active'
             and sp.code in ('essentiel', 'premium', 'expert')
             and (s.starts_at is null or s.starts_at <= now())
             and (s.ends_at is null or s.ends_at > now()));
$$;
revoke all on function public.has_essentiel_access() from public, anon;
grant execute on function public.has_essentiel_access() to authenticated;

-- ---------------------------------------------------------------------------
-- Période d'un nouvel accès (interne) : prolonge l'accès de même niveau,
-- ne rétrograde jamais un accès supérieur et ne fait perdre aucun jour payé.
-- Retourne le début et la fin du nouvel accès ; les accès remplacés sont clos.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_access_period(p_user_id uuid, p_plan_code text, p_months integer, out v_start timestamptz, out v_end timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_high_end timestamptz;
begin
  if p_plan_code = 'essentiel' then
    -- Commence après la fin d'un accès Premium ou Accompagnement en cours
    select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
    where s.user_id = p_user_id and s.status = 'active' and sp.code in ('premium', 'expert');
    -- Prolonge l'Essentiel en cours
    select greatest(v_start, coalesce(max(s.ends_at), v_start)) into v_high_end
    from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
    where s.user_id = p_user_id and s.status = 'active' and sp.code = 'essentiel';
    v_end := v_high_end + make_interval(months => p_months);
    update public.subscriptions s set status = 'expiree'
      from public.subscription_plans sp
      where sp.id = s.plan_id and s.user_id = p_user_id and s.status = 'active' and sp.code = 'essentiel';
  else
    -- Premium / Accompagnement : prolonge l'accès supérieur en cours (règle existante)
    select greatest(now(), coalesce(max(s.ends_at), now())) into v_high_end
    from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
    where s.user_id = p_user_id and s.status = 'active' and sp.code <> 'essentiel';
    v_start := now();
    v_end := v_high_end + make_interval(months => p_months);
    update public.subscriptions s set status = 'expiree'
      from public.subscription_plans sp
      where sp.id = s.plan_id and s.user_id = p_user_id and s.status = 'active' and sp.code <> 'essentiel';
    -- Les jours Essentiel restants reprennent après la fin du nouvel accès
    update public.subscriptions s
      set starts_at = v_end, ends_at = v_end + (s.ends_at - greatest(now(), coalesce(s.starts_at, now())))
      from public.subscription_plans sp
      where sp.id = s.plan_id and s.user_id = p_user_id and s.status = 'active' and sp.code = 'essentiel'
        and s.ends_at > now();
  end if;
end;
$$;
revoke all on function public.prepare_access_period(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.prepare_access_period(uuid, text, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Activation d'un achat confirmé par la boutique : 12 mois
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
  v_start timestamptz;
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

  select * into v_start, v_end from public.prepare_access_period(p_user_id, v_plan.code, 12);

  insert into public.payments (user_id, purpose, amount_fcfa, provider, provider_reference, status, confirmed_via, confirmed_at, metadata)
  values (p_user_id, 'abonnement', v_bought.price_fcfa, 'lien_externe', v_p.sale_id, 'reussi',
          case when v_p.source = 'notification_boutique' then 'webhook_verifie' else 'api_verifiee' end, now(),
          jsonb_build_object('boutique', 'chariow', 'produit', v_p.store_product_id, 'montant_boutique', v_p.amount,
                             'devise_boutique', v_p.currency, 'source', v_p.source, 'mois', 12))
  returning id into v_payment;

  insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, payment_id)
  values (p_user_id, v_plan.id, 'active', v_start, v_end, 'paiement_verifie', v_payment)
  returning id into v_sub;

  update public.store_purchases set user_id = p_user_id, subscription_id = v_sub, claimed_at = now() where id = v_p.id;

  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, 'systeme', 'Votre accès ' || v_plan.name || ' est actif',
          'Merci pour votre achat ! Il a été confirmé par la boutique : votre accès est actif '
            || case when v_start > now() + interval '1 minute'
                    then 'du ' || to_char(v_start, 'DD/MM/YYYY') || ' (après votre accès actuel) '
                    else '' end
            || 'jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || ' (12 mois).',
          '/profil/abonnement');
  return v_sub;
end;
$$;

-- ---------------------------------------------------------------------------
-- Validation d'une demande par l'administrateur : 1 à 12 mois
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
  v_plan_code text;
  v_admin uuid := (select auth.uid());
  v_start timestamptz;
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
  select name, code into v_plan_name, v_plan_code from public.subscription_plans where id = v_sub.plan_id;
  select code_key into v_key from public.payments where id = v_sub.payment_id;

  if p_approve then
    if exists (select 1 from public.store_purchases where code_key = v_key and user_id is not null and user_id <> v_sub.user_id) then
      raise exception 'Ce code a déjà activé un autre compte' using errcode = '23505';
    end if;
    select * into v_start, v_end from public.prepare_access_period(v_sub.user_id, v_plan_code, p_months);

    update public.payments
      set status = 'reussi', confirmed_via = 'validation_admin', confirmed_by = v_admin, confirmed_at = now(),
          metadata = metadata || jsonb_build_object('note_admin', p_note, 'mois', p_months)
      where id = v_sub.payment_id;
    update public.subscriptions
      set status = 'active', starts_at = v_start, ends_at = v_end, granted_by = v_admin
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

-- ---------------------------------------------------------------------------
-- Activation directe par un administrateur : 1 à 12 mois
-- ---------------------------------------------------------------------------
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

  update public.payments set status = 'annule'
    where id in (select payment_id from public.subscriptions where user_id = p_user_id and status = 'en_attente') and status = 'en_attente';
  update public.subscriptions set status = 'annulee' where user_id = p_user_id and status = 'en_attente';
  select * into v_start, v_end from public.prepare_access_period(p_user_id, v_plan.code, p_months);

  insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, granted_by)
  values (p_user_id, v_plan.id, 'active', v_start, v_end, 'validation_admin', v_admin)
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
-- Rappels et échéances : un accès de niveau inférieur ne remplace pas un accès
-- supérieur (le membre Premium est prévenu même s'il garde l'Essentiel ensuite)
-- ---------------------------------------------------------------------------
create or replace function public.subscription_reminders()
returns table (user_id uuid, stage smallint, ends_at timestamptz, plan_name text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select s.id, s.user_id, s.ends_at, sp.name as plan_name, sp.code as plan_code,
           case when s.ends_at <= now() + interval '1 day' then 1::smallint
                when s.ends_at <= now() + interval '7 days' then 7::smallint
                else 30::smallint end as stage
    from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
    where s.status = 'active' and s.ends_at is not null
      and s.ends_at > now() and s.ends_at <= now() + interval '30 days'
      -- Aucun rappel si un autre accès de même niveau ou supérieur prend le relais
      and not exists (select 1 from public.subscriptions o
                      join public.subscription_plans op on op.id = o.plan_id
                      where o.user_id = s.user_id and o.id <> s.id and o.status = 'active'
                        and (o.ends_at is null or o.ends_at > s.ends_at)
                        and public.plan_rank(op.code) >= public.plan_rank(sp.code))
  ), sent as (
    update public.subscriptions s set reminder_stage = d.stage
    from due d
    where s.id = d.id and (s.reminder_stage is null or s.reminder_stage > d.stage)
    returning s.user_id, d.stage, s.ends_at, d.plan_name, d.plan_code
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, link)
    select x.user_id, 'systeme',
           case x.stage when 1 then 'Votre accès ' || x.plan_name || ' se termine demain'
                        else 'Votre accès ' || x.plan_name || ' se termine dans ' || x.stage || ' jours' end,
           'Il reste actif jusqu''au ' || to_char(x.ends_at, 'DD/MM/YYYY')
             || case when x.plan_code = 'essentiel'
                     then '. Renouvelez-le pour garder l''Assistant PILOT IA et les Vidéos BRVM.'
                     else '. Renouvelez-le pour garder l''Académie complète et toutes les fonctionnalités Premium.' end,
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
    -- Prévenu seulement si aucun accès de même niveau ou supérieur n'est encore actif
    select distinct on (e.user_id) e.user_id, sp.name as plan_name, sp.code as plan_code
    from expired e join public.subscription_plans sp on sp.id = e.plan_id
    where not exists (select 1 from public.subscriptions o
                      join public.subscription_plans op on op.id = o.plan_id
                      where o.user_id = e.user_id and o.status = 'active' and (o.ends_at is null or o.ends_at > now())
                        and public.plan_rank(op.code) >= public.plan_rank(sp.code))
    order by e.user_id, public.plan_rank(sp.code) desc
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, link)
    select a.user_id, 'systeme', 'Votre accès ' || a.plan_name || ' est arrivé à échéance',
           case when a.plan_code = 'essentiel'
                then 'Merci pour ces mois passés ensemble ! Renouvelez votre accès Essentiel pour retrouver l''Assistant PILOT IA '
                       || 'et les Vidéos BRVM. Votre portefeuille et vos données restent conservés.'
                else 'Merci pour ces mois passés ensemble ! Renouvelez votre accès pour retrouver l''Académie complète et '
                       || 'toutes les fonctionnalités Premium. Votre portefeuille et vos données restent conservés.' end,
           '/profil/abonnement'
    from alone a
    returning 1
  )
  select a.user_id, a.plan_name from alone a;
$$;
revoke all on function public.expire_subscriptions() from public, anon, authenticated;
grant execute on function public.expire_subscriptions() to service_role;

-- ---------------------------------------------------------------------------
-- Liste des comptes (administration) : l'accès affiché est le plus élevé en cours
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_search text default null, p_role text default null, p_limit integer default 25, p_offset integer default 0)
returns table (
  id uuid,
  email text,
  full_name text,
  country text,
  role text,
  suspended boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  plan_name text,
  premium_until timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(lower(coalesce(p_search, ''))), '');
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('gratuit', 'premium', 'administrateur', 'suspendu') then
    raise exception 'Filtre invalide' using errcode = '22023';
  end if;

  return query
  with filtered as (
    select p.*
    from public.profiles p
    where (v_search is null
           or strpos(lower(p.email), v_search) > 0
           or strpos(lower(p.full_name), v_search) > 0)
      and (p_role is null
           or (p_role = 'suspendu' and p.suspended)
           or (p_role <> 'suspendu' and p.role = p_role))
  )
  select f.id, f.email, f.full_name, f.country, f.role, f.suspended, f.created_at,
         u.last_sign_in_at,
         s.plan_name, s.ends_at,
         count(*) over () as total_count
  from filtered f
  left join auth.users u on u.id = f.id
  left join lateral (
    select sp.name as plan_name, sub.ends_at
    from public.subscriptions sub
    join public.subscription_plans sp on sp.id = sub.plan_id
    where sub.user_id = f.id and sub.status = 'active' and (sub.ends_at is null or sub.ends_at > now())
      and (sub.starts_at is null or sub.starts_at <= now())
    order by public.plan_rank(sp.code) desc, sub.ends_at desc nulls first
    limit 1
  ) s on true
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
