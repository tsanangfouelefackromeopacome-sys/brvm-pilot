-- =============================================================================
-- BRVM PILOT — Migration 9 : outils d'administration
-- =============================================================================
-- 1. admin_list_users : liste paginée des comptes (dernière connexion, abonnement actif).
-- 2. admin_stats : indicateurs étendus (abonnements payés, éléments à traiter).
-- 3. admin_notify_dividend_holders : signale explicitement un dividende de démonstration.
-- Toutes les fonctions vérifient is_admin() côté base.
-- =============================================================================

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
    where sub.user_id = f.id and sub.status = 'active' and sub.ends_at > now()
    order by sub.ends_at desc
    limit 1
  ) s on true
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.admin_list_users(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, text, integer, integer) to authenticated;

-- -----------------------------------------------------------------------------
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
                       where s.status = 'active' and s.ends_at > now()),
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

-- -----------------------------------------------------------------------------
create or replace function public.admin_notify_dividend_holders(p_dividend_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_symbol text;
  v_dpa numeric;
  v_date date;
  v_demo boolean;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;

  select s.symbol, d.amount_per_share, d.payment_date, d.source_type = 'demo'
    into v_symbol, v_dpa, v_date, v_demo
  from public.dividends d join public.securities s on s.id = d.security_id
  where d.id = p_dividend_id;
  if not found then
    raise exception 'Dividende introuvable' using errcode = 'P0002';
  end if;

  insert into public.notifications (user_id, kind, title, body, link)
  select h.user_id, 'dividende',
         'Dividende annoncé : ' || v_symbol,
         'Un dividende de ' || v_dpa || ' FCFA par action a été enregistré'
           || coalesce(' (paiement prévu le ' || to_char(v_date, 'DD/MM/YYYY') || ')', '')
           || '.'
           || case when v_demo then ' Donnée de démonstration (fictive).' else ' Vérifiez la source avant toute décision.' end,
         '/dividendes'
  from (
    select t.user_id
    from public.transactions t
    join public.dividends d on d.security_id = t.security_id and d.id = p_dividend_id
    group by t.user_id
    having sum(case when t.side = 'achat' then t.quantity else -t.quantity end) > 0
  ) h
  join public.profiles p on p.id = h.user_id
  where not p.suspended
    and coalesce((p.notification_preferences ->> 'alertes_dividendes')::boolean, true);
  get diagnostics v_count = row_count;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'alerte_dividende', 'dividende', p_dividend_id::text,
          jsonb_build_object('destinataires', v_count, 'demo', v_demo));
  return v_count;
end;
$$;
