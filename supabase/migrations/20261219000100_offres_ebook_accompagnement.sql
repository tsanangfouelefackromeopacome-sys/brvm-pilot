-- =============================================================================
-- BRVM PILOT — Migration 14 : offres liées à la boutique (e-book, accompagnement)
-- -----------------------------------------------------------------------------
-- * Gratuit (inchangé), Premium = achat de l'e-book (5 000 FCFA, paiement unique),
--   Accompagnement (30 000 FCFA, paiement unique). La formule à 2 500 FCFA/mois
--   disparaît. Les codes techniques restent 'premium' et 'expert'.
-- * L'achat se fait sur la boutique externe (Chariow). Le membre saisit ensuite le
--   code reçu après l'achat ; un administrateur le vérifie puis active l'accès.
--   Aucune activation automatique.
-- * Durée d'accès choisie par l'administrateur, y compris « sans limite » (0 mois).
-- * Activation directe par un administrateur (membre qui a contacté le fondateur).
-- =============================================================================

update public.subscription_plans set
  description = 'Pour découvrir la BRVM et commencer à apprendre.',
  features = array['Tableau de bord et marché (cours de clôture officiels de la BRVM)', 'Portefeuille et suivi des dividendes',
                   'Bilan de la séance chaque soir', 'BRVM Inspiration au quotidien', 'Lexique complet',
                   'Cours d''introduction de l''Académie']
where code = 'gratuit';

update public.subscription_plans set
  name = 'Premium + e-book',
  description = 'Achetez l''e-book « La BRVM pour les Nuls » et débloquez Premium dans BRVM PILOT.',
  price_fcfa = 5000,
  billing_period = 'aucun',
  is_price_indicative = false,
  purchase_url = 'https://digitalagency.mychariow.shop/prd_zdl29x',
  features = array['Tout le plan Gratuit', 'E-books « La BRVM pour les Nuls » et « Comment investir à la BRVM »',
                   'Toute l''Académie (cours avancés)', 'Assistant PILOT IA étendu', 'Alertes dividendes',
                   'Archives complètes de BRVM Inspiration']
where code = 'premium';

update public.subscription_plans set
  name = 'Accompagnement',
  description = 'De zéro à votre premier investissement à la BRVM, accompagné pas à pas.',
  price_fcfa = 30000,
  billing_period = 'aucun',
  is_price_indicative = false,
  purchase_url = 'https://digitalagency.mychariow.shop/prd_m9s4lf',
  features = array['Tout le plan Premium + e-book', 'Mise en relation avec une SGI pour ouvrir votre compte-titres',
                   'Stratégie définie ensemble selon votre profil et vos objectifs',
                   'Liste d''actions à étudier, établie ensemble selon votre profil', 'Outils de suivi de portefeuille']
where code = 'expert';

-- Validation d'une demande : p_months = 0 pour un accès sans limite de durée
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
  v_end timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if p_months is null or p_months < 0 or p_months > 24 then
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
    v_end := case when p_months = 0 then null else v_start + make_interval(months => p_months) end;

    update public.payments
      set status = 'reussi', confirmed_via = 'validation_admin', confirmed_by = v_admin, confirmed_at = now(),
          metadata = metadata || jsonb_build_object('note_admin', p_note)
      where id = v_sub.payment_id;
    update public.subscriptions
      set status = 'active', starts_at = v_start, ends_at = v_end, granted_by = v_admin
      where id = v_sub.id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_sub.user_id, 'systeme', 'Votre accès ' || v_plan_name || ' est actif',
            'Merci ! Votre achat a été vérifié. '
              || case when v_end is null then 'Accès sans limite de durée.'
                      else 'Accès valable jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || '.' end,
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

-- Activation directe par un administrateur (membre qui a contacté le fondateur,
-- achat vérifié par l'équipe). Aucun paiement n'est créé ni présumé.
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
  if p_months is null or p_months < 0 or p_months > 24 then
    raise exception 'Durée invalide' using errcode = '22023';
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
  -- Une demande en attente devient sans objet
  update public.payments set status = 'annule'
    where id in (select payment_id from public.subscriptions where user_id = p_user_id and status = 'en_attente') and status = 'en_attente';
  update public.subscriptions set status = 'annulee' where user_id = p_user_id and status = 'en_attente';
  v_end := case when p_months = 0 then null else v_start + make_interval(months => p_months) end;

  insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, granted_by)
  values (p_user_id, v_plan.id, 'active', v_start, v_end, 'validation_admin', v_admin)
  returning id into v_sub;

  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, 'systeme', 'Votre accès ' || v_plan.name || ' est actif',
          'Votre accès a été activé par l''équipe BRVM PILOT. '
            || case when v_end is null then 'Accès sans limite de durée.'
                    else 'Accès valable jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || '.' end,
          '/profil/abonnement');

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values (v_admin, 'abonnement_attribue', 'profile', p_user_id::text,
          jsonb_build_object('offre', v_plan.code, 'mois', p_months, 'note', v_note));
  return v_sub;
end;
$$;

revoke all on function public.admin_grant_subscription(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_grant_subscription(uuid, text, integer, text) to authenticated;

-- Liste des comptes : un accès sans limite de durée (ends_at nul) est un accès actif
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
    order by sub.ends_at desc nulls first
    limit 1
  ) s on true
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;


-- Indicateurs : les accès sans limite de durée comptent parmi les abonnés actifs
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'inscriptions_total', (select count(*) from public.profiles),
    'inscriptions_30j', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'utilisateurs_actifs_30j', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'utilisateurs_premium', (select count(*) from public.profiles where role = 'premium'),
    'abonnes_actifs', (select count(distinct s.user_id) from public.subscriptions s
                       where s.status = 'active' and (s.ends_at is null or s.ends_at > now())),
    'utilisateurs_suspendus', (select count(*) from public.profiles where suspended),
    'vues_contenu_30j', (select count(*) from public.app_events
                         where event_type = 'vue_contenu' and created_at > now() - interval '30 days'),
    'clics_ebook_30j', (select count(*) from public.app_events
                        where event_type = 'clic_ebook' and created_at > now() - interval '30 days'),
    'clics_accompagnement_30j', (select count(*) from public.app_events
                                 where event_type = 'clic_accompagnement' and created_at > now() - interval '30 days'),
    'clics_abonnement_30j', (select count(*) from public.app_events
                             where event_type = 'clic_abonnement' and created_at > now() - interval '30 days'),
    'partages_30j', (select count(*) from public.app_events
                     where event_type = 'partage' and created_at > now() - interval '30 days'),
    'commandes_total', (select count(*) from public.ebook_orders),
    'commandes_payees', (select count(*) from public.ebook_orders where status = 'payee'),
    'revenus_confirmes_fcfa', (select coalesce(sum(amount_fcfa), 0) from public.payments where status = 'reussi'),
    'transactions_enregistrees', (select count(*) from public.transactions),
    'conversations_ia', (select count(*) from public.ai_conversations),
    'questions_ia_30j', (select count(*) from public.ai_messages
                         where role = 'user' and created_at > now() - interval '30 days'),
    'lecons_terminees_30j', (select count(*) from public.learning_progress
                             where completed_at > now() - interval '30 days'),
    -- À traiter
    'demandes_abonnement', (select count(*) from public.subscriptions where status = 'en_attente'),
    'messages_contact', (select count(*) from public.contact_messages where status = 'nouveau'),
    'actualites_brouillons', (select count(*) from public.news_articles where status = 'brouillon'),
    'suggestions_ia', (select count(*) from public.inspiration_posts where ai_generated and validated_by is null),
    'sources_en_erreur', (select count(*) from public.data_sources where is_enabled and status = 'erreur')
  );
end;
$$;
