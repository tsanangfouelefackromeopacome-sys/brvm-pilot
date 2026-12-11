-- =============================================================================
-- SEED LOCAL UNIQUEMENT — Référentiel et données de marché de DÉMONSTRATION
-- =============================================================================
-- * Les noms, symboles et secteurs ci-dessous constituent un référentiel de
--   départ À VÉRIFIER par un administrateur auprès de la BRVM (reference_verified = false).
-- * TOUS les cours, volumes et valeurs d'indices sont FICTIFS, générés de façon
--   déterministe, et marqués is_demo = true. Ils ne reflètent aucune séance réelle.
-- =============================================================================

insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, last_sync_at, license_note)
values
  ('demo_marche', 'Données de démonstration (cours fictifs)', 'marche', 'demo', true, true, 'ok', now(),
   'Cours générés automatiquement pour la démonstration. Aucune valeur réelle.'),
  ('brvm_officiel', 'Flux officiel BRVM / fournisseur licencié', 'marche', 'api_licenciee', false, false, 'non_configure', null,
   'Nécessite un accord de diffusion de données avec la BRVM ou un fournisseur agréé, puis la configuration de MARKET_DATA_PROVIDER.'),
  ('actualites_manuelles', 'Actualités saisies par l''équipe', 'actualites', 'saisie_manuelle', false, true, 'ok', now(),
   'Résumés rédigés par l''équipe avec lien vers la source originale.');
-- Les flux RSS autorisés sont déclarés un par un par l'administration (Admin > Sources),
-- chacun avec la description de l'autorisation obtenue.

-- Sociétés (référentiel de départ à vérifier) -----------------------------------------
with src (symbol, name, slug, sector, country) as (
  values
  ('SNTS', 'Sonatel', 'sonatel', 'Télécommunications', 'Sénégal'),
  ('ORAC', 'Orange Côte d''Ivoire', 'orange-cote-divoire', 'Télécommunications', 'Côte d''Ivoire'),
  ('ONTBF', 'Onatel Burkina Faso', 'onatel-burkina-faso', 'Télécommunications', 'Burkina Faso'),
  ('ETIT', 'Ecobank Transnational Incorporated', 'ecobank-transnational', 'Services financiers', 'Togo'),
  ('SGBC', 'Société Générale Côte d''Ivoire', 'societe-generale-cote-divoire', 'Services financiers', 'Côte d''Ivoire'),
  ('SIBC', 'Société Ivoirienne de Banque', 'societe-ivoirienne-de-banque', 'Services financiers', 'Côte d''Ivoire'),
  ('NSBC', 'NSIA Banque Côte d''Ivoire', 'nsia-banque-cote-divoire', 'Services financiers', 'Côte d''Ivoire'),
  ('ECOC', 'Ecobank Côte d''Ivoire', 'ecobank-cote-divoire', 'Services financiers', 'Côte d''Ivoire'),
  ('BICC', 'BICICI', 'bicici', 'Services financiers', 'Côte d''Ivoire'),
  ('CBIBF', 'Coris Bank International Burkina Faso', 'coris-bank-international', 'Services financiers', 'Burkina Faso'),
  ('BOAB', 'Bank of Africa Bénin', 'bank-of-africa-benin', 'Services financiers', 'Bénin'),
  ('BOABF', 'Bank of Africa Burkina Faso', 'bank-of-africa-burkina-faso', 'Services financiers', 'Burkina Faso'),
  ('BOAC', 'Bank of Africa Côte d''Ivoire', 'bank-of-africa-cote-divoire', 'Services financiers', 'Côte d''Ivoire'),
  ('BOAM', 'Bank of Africa Mali', 'bank-of-africa-mali', 'Services financiers', 'Mali'),
  ('BOAN', 'Bank of Africa Niger', 'bank-of-africa-niger', 'Services financiers', 'Niger'),
  ('BOAS', 'Bank of Africa Sénégal', 'bank-of-africa-senegal', 'Services financiers', 'Sénégal'),
  ('ORGT', 'Oragroup', 'oragroup', 'Services financiers', 'Togo'),
  ('CFAC', 'CFAO Motors Côte d''Ivoire', 'cfao-motors-cote-divoire', 'Distribution', 'Côte d''Ivoire'),
  ('TTLC', 'TotalEnergies Marketing Côte d''Ivoire', 'totalenergies-marketing-cote-divoire', 'Distribution', 'Côte d''Ivoire'),
  ('TTLS', 'TotalEnergies Marketing Sénégal', 'totalenergies-marketing-senegal', 'Distribution', 'Sénégal'),
  ('SHEC', 'Vivo Energy Côte d''Ivoire', 'vivo-energy-cote-divoire', 'Distribution', 'Côte d''Ivoire'),
  ('CIEC', 'CIE Côte d''Ivoire', 'cie-cote-divoire', 'Services publics', 'Côte d''Ivoire'),
  ('SDCC', 'SODECI', 'sodeci', 'Services publics', 'Côte d''Ivoire'),
  ('PALC', 'Palm Côte d''Ivoire', 'palm-cote-divoire', 'Agriculture', 'Côte d''Ivoire'),
  ('SPHC', 'SAPH Côte d''Ivoire', 'saph-cote-divoire', 'Agriculture', 'Côte d''Ivoire'),
  ('SOGC', 'SOGB Côte d''Ivoire', 'sogb-cote-divoire', 'Agriculture', 'Côte d''Ivoire'),
  ('NTLC', 'Nestlé Côte d''Ivoire', 'nestle-cote-divoire', 'Industrie', 'Côte d''Ivoire'),
  ('SLBC', 'Solibra Côte d''Ivoire', 'solibra-cote-divoire', 'Industrie', 'Côte d''Ivoire'),
  ('UNLC', 'Unilever Côte d''Ivoire', 'unilever-cote-divoire', 'Industrie', 'Côte d''Ivoire'),
  ('FTSC', 'Filtisac Côte d''Ivoire', 'filtisac-cote-divoire', 'Industrie', 'Côte d''Ivoire'),
  ('SDSC', 'Africa Global Logistics Côte d''Ivoire', 'africa-global-logistics-cote-divoire', 'Transport', 'Côte d''Ivoire'),
  ('LNBB', 'Loterie Nationale du Bénin', 'loterie-nationale-du-benin', 'Autres secteurs', 'Bénin')
),
ins as (
  insert into public.companies (name, slug, sector, country, description, reference_verified)
  select name, slug, sector, country,
         'Fiche de référence à compléter et à vérifier par l''équipe BRVM PILOT à partir des publications officielles de la société et de la BRVM.',
         false
  from src
  returning id, slug
)
insert into public.securities (company_id, symbol, security_type)
select ins.id, src.symbol, 'action'
from ins join src on src.slug = ins.slug;

-- Indices (valeurs fictives, base 1 000) ---------------------------------------------
insert into public.market_indices (code, name, description, position) values
  ('BRVM_COMPOSITE', 'BRVM Composite', 'Indice regroupant l''ensemble des actions cotées. Valeurs affichées : démonstration (base fictive 1 000).', 1),
  ('BRVM_30', 'BRVM 30', 'Indice des valeurs les plus liquides. Valeurs affichées : démonstration (base fictive 1 000).', 2),
  ('BRVM_PRESTIGE', 'BRVM Prestige', 'Indice des sociétés répondant à des critères de qualité. Valeurs affichées : démonstration (base fictive 1 000).', 3);

-- Cours fictifs : marche aléatoire déterministe sur ~6 mois de jours ouvrés ----------
with src as (select id from public.data_sources where code = 'demo_marche'),
days as (
  select d::date as day
  from generate_series(current_date - 182, current_date - 1, interval '1 day') d
  where extract(isodow from d) < 6
),
base as (
  select s.id, s.symbol, (500 + (abs(hashtext('base' || s.symbol)) % 19500))::numeric as base_price
  from public.securities s
),
noise as (
  select b.id, b.symbol, b.base_price, dd.day,
         (((abs(hashtext(b.symbol || dd.day::text)) % 2001) - 1000) / 1000.0) * 0.016
           + ((abs(hashtext('trend' || b.symbol)) % 7) - 3) * 0.0004 as r
  from base b cross join days dd
),
walk as (
  select *, sum(r) over (partition by id order by day) as cum from noise
)
insert into public.market_prices (security_id, price_date, open, high, low, close, volume, traded_value, source_id, is_demo)
select
  w.id,
  w.day,
  greatest(5, round(w.base_price * exp(w.cum - w.r / 2) / 5) * 5),
  greatest(5, round(w.base_price * exp(w.cum + abs(w.r) / 2 + 0.004) / 5) * 5),
  greatest(5, round(w.base_price * exp(w.cum - abs(w.r) / 2 - 0.004) / 5) * 5),
  greatest(5, round(w.base_price * exp(w.cum) / 5) * 5),
  v.volume,
  v.volume * greatest(5, round(w.base_price * exp(w.cum) / 5) * 5),
  (select id from src),
  true
from walk w
cross join lateral (select (10 + abs(hashtext('vol' || w.symbol || w.day::text)) % 6000)::bigint as volume) v;

-- Indices calculés à partir de la moyenne des rendements fictifs
with src as (select id from public.data_sources where code = 'demo_marche'),
daily as (
  select mp.price_date,
         avg(ln(mp.close / first_close.close)) as avg_log_return
  from public.market_prices mp
  join lateral (
    select close from public.market_prices f
    where f.security_id = mp.security_id order by f.price_date asc limit 1
  ) first_close on true
  group by mp.price_date
)
insert into public.market_index_values (index_id, value_date, value, source_id, is_demo)
select i.id, d.price_date,
       round(1000 * exp(d.avg_log_return * case i.code when 'BRVM_30' then 1.1 when 'BRVM_PRESTIGE' then 0.9 else 1 end), 2),
       (select id from src), true
from daily d cross join public.market_indices i;

-- Dividendes FICTIFS (historique N-1 et annonces N) ------------------------------------
insert into public.dividends (security_id, fiscal_year, amount_per_share, ex_date, payment_date, status, source_type, source_label)
select s.id,
       extract(year from current_date)::int - 2,
       greatest(5, round(lq.close * (0.04 + (abs(hashtext('dy' || s.symbol)) % 50) / 1000.0) / 5) * 5),
       (current_date - 365 + (abs(hashtext('pd' || s.symbol)) % 120) - 10),
       (current_date - 365 + (abs(hashtext('pd' || s.symbol)) % 120)),
       'verse', 'demo', 'Donnée de démonstration (fictive)'
from public.securities s
join public.latest_quotes lq on lq.security_id = s.id
where abs(hashtext('div' || s.symbol)) % 3 <> 0;

insert into public.dividends (security_id, fiscal_year, amount_per_share, ex_date, payment_date, status, source_type, source_label)
select s.id,
       extract(year from current_date)::int - 1,
       greatest(5, round(lq.close * (0.045 + (abs(hashtext('dy2' || s.symbol)) % 55) / 1000.0) / 5) * 5),
       (current_date + (abs(hashtext('pd2' || s.symbol)) % 150) - 40),
       (current_date + (abs(hashtext('pd2' || s.symbol)) % 150) - 30),
       case when (abs(hashtext('pd2' || s.symbol)) % 150) - 30 < 0 then 'verse' else 'annonce' end,
       'demo', 'Donnée de démonstration (fictive)'
from public.securities s
join public.latest_quotes lq on lq.security_id = s.id
where abs(hashtext('div' || s.symbol)) % 3 <> 0;

-- Données financières et publications FICTIVES pour quelques sociétés --------------------
insert into public.company_financials (company_id, fiscal_year, revenue, net_income, equity, shares_outstanding, source_label, is_demo)
select c.id, y.y,
       (abs(hashtext('ca' || c.slug)) % 900 + 50)::numeric * 1000000000 * (1 + (y.y - 2022) * 0.06),
       (abs(hashtext('rn' || c.slug)) % 90 + 5)::numeric * 1000000000 * (1 + (y.y - 2022) * 0.04),
       (abs(hashtext('cp' || c.slug)) % 400 + 40)::numeric * 1000000000,
       (abs(hashtext('nb' || c.slug)) % 90 + 10)::bigint * 1000000,
       'Donnée de démonstration (fictive)', true
from public.companies c
cross join (values (2022), (2023), (2024)) as y(y);

insert into public.company_publications (company_id, title, publication_type, published_on, is_demo)
select c.id, p.title, p.kind, current_date - p.days_ago, true
from public.companies c
cross join (values
  ('Exemple — États financiers annuels (démonstration)', 'etats_financiers', 95),
  ('Exemple — Communiqué de presse (démonstration)', 'communique', 40),
  ('Exemple — Avis de convocation à l''assemblée générale (démonstration)', 'avis_assemblee', 20)
) as p(title, kind, days_ago);
