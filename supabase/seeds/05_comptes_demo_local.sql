-- =============================================================================
-- SEED LOCAL UNIQUEMENT — Comptes de démonstration
-- =============================================================================
-- ⚠️ NE JAMAIS EXÉCUTER SUR UN PROJET DE PRODUCTION : les mots de passe ci-dessous
-- sont publics (dépôt Git). Voir docs/DEPLOIEMENT.md, section « Données initiales ».
-- -----------------------------------------------------------------------------
-- Comptes de démonstration — ENVIRONNEMENT LOCAL UNIQUEMENT
-- (`supabase db push` ne l'exécute pas ; n'utilisez jamais --include-seed en production)
--   demo@brvmpilot.local   / DemoPilot2026   (utilisateur gratuit)
--   admin@brvmpilot.local  / AdminPilot2026  (administrateur)
-- -----------------------------------------------------------------------------
do $$
declare
  v_demo uuid := '11111111-1111-4111-8111-111111111111';
  v_admin uuid := '22222222-2222-4222-8222-222222222222';
  v_portfolio uuid;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values
    ('00000000-0000-0000-0000-000000000000', v_demo, 'authenticated', 'authenticated', 'demo@brvmpilot.local',
     extensions.crypt('DemoPilot2026', extensions.gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"Awa Démo"}', now(), now(), now(),
     '', '', '', '', '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated', 'admin@brvmpilot.local',
     extensions.crypt('AdminPilot2026', extensions.gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"Admin Démo"}', now(), now(), now(),
     '', '', '', '', '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values
    (gen_random_uuid(), v_demo, v_demo::text,
     jsonb_build_object('sub', v_demo::text, 'email', 'demo@brvmpilot.local', 'email_verified', true),
     'email', now(), now(), now()),
    (gen_random_uuid(), v_admin, v_admin::text,
     jsonb_build_object('sub', v_admin::text, 'email', 'admin@brvmpilot.local', 'email_verified', true),
     'email', now(), now(), now());

  update public.profiles set role = 'administrateur', onboarding_completed = true where id = v_admin;
  update public.profiles set onboarding_completed = true, country = 'Côte d''Ivoire' where id = v_demo;

  -- Transactions fictives du compte de démonstration (prix issus des cours fictifs)
  select id into v_portfolio from public.portfolios where user_id = v_demo and is_default;

  insert into public.transactions (user_id, portfolio_id, security_id, side, trade_date, quantity, unit_price, fees, broker, notes)
  select v_demo, v_portfolio, s.id, x.side, mp.price_date, x.qty, mp.close, round(mp.close * x.qty * 0.012), 'SGI de démonstration',
         'Transaction fictive (compte de démonstration)'
  from (values
    ('SNTS', 'achat', 150, 20),
    ('ORAC', 'achat', 120, 15),
    ('SGBC', 'achat', 100, 10),
    ('SNTS', 'achat', 120, 8),
    ('PALC', 'achat', 90, 40),
    ('PALC', 'vente', 30, 15),
    ('ETIT', 'achat', 80, 300)
  ) as x(symbol, side, days_ago, qty)
  join public.securities s on s.symbol = x.symbol
  join lateral (
    select price_date, close from public.market_prices
    where security_id = s.id and price_date <= current_date - x.days_ago
    order by price_date desc limit 1
  ) mp on true;

  insert into public.watchlist_items (watchlist_id, security_id)
  select w.id, s.id from public.watchlists w, public.securities s
  where w.user_id = v_demo and s.symbol in ('SNTS', 'ORAC', 'SGBC', 'CIEC');

  insert into public.notifications (user_id, kind, title, body, link) values
    (v_demo, 'systeme', 'Bienvenue sur BRVM PILOT', 'Votre compte de démonstration contient des transactions fictives pour explorer l''application.', '/tableau-de-bord'),
    (v_demo, 'academie', 'Nouveau cours disponible', 'Découvrez le cours « Comprendre les dividendes » dans l''Académie.', '/academie');
end;
$$;
