-- =============================================================================
-- Rapports des sociétés cotées (brvm.org › Rapports sociétés cotées)
-- -----------------------------------------------------------------------------
-- 1. Les documents publiés par la BRVM pour chaque société (états financiers, rapports
--    annuels, rapports d'activité trimestriels et semestriels) sont collectés automatiquement :
--    titre, date, type et lien vers le PDF original (aucune copie du document).
-- 2. L'IA lit les états financiers annuels et PROPOSE les chiffres clés. Rien n'est publié
--    sans la validation d'un administrateur, qui compare avec le document.
-- =============================================================================

-- Nouveaux types de documents
alter table public.company_publications drop constraint company_publications_publication_type_check;
alter table public.company_publications add constraint company_publications_publication_type_check
  check (publication_type in ('etats_financiers', 'rapport_annuel', 'rapport_activite', 'communique', 'avis_assemblee', 'dividende', 'autre'));

-- Actualités : nouveau type de document « rapport d'une société cotée »
alter table public.news_articles drop constraint news_articles_doc_type_check;
alter table public.news_articles add constraint news_articles_doc_type_check check (doc_type is null or doc_type in (
  'communique', 'convocation_ag', 'projet_resolution', 'franchissement_seuil', 'changement_dirigeants',
  'notation', 'avis_brvm', 'actualite_brvm', 'actualite_amf', 'communique_amf', 'rapport_amf', 'reglementation_amf',
  'rapport_societe'));

insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, url, license_note, news_category)
values
  ('brvm_rapports', 'Rapports des sociétés cotées (brvm.org)', 'actualites', 'publication_officielle', false, true, 'non_configure',
   'https://www.brvm.org/fr/rapports-societes-cotees',
   'Rapports publiés librement par la BRVM pour chaque société cotée : seuls le titre, la date, le type et le lien vers le document original sont repris. Collecte respectant le robots.txt (10 s entre deux pages).',
   'resultats_financiers')
on conflict (code) do nothing;

-- Chiffres proposés par l'IA, en attente de vérification
create table public.company_financial_proposals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  publication_id uuid not null unique references public.company_publications (id) on delete cascade,
  status text not null default 'a_verifier' check (status in ('a_verifier', 'valide', 'rejete', 'illisible')),
  fiscal_year smallint check (fiscal_year is null or fiscal_year between 1990 and 2100),
  -- Comptes de la société seule ou du groupe (consolidés), tels qu'indiqués dans le document
  scope text check (scope is null or scope in ('sociaux', 'consolides')),
  -- Intitulé de la ligne de revenus lue (chiffre d'affaires, produit net bancaire…)
  revenue_label text check (revenue_label is null or char_length(revenue_label) <= 80),
  -- Montants convertis en FCFA
  revenue numeric(18, 0),
  net_income numeric(18, 0),
  equity numeric(18, 0),
  shares_outstanding bigint check (shares_outstanding is null or shares_outstanding > 0),
  -- Unité indiquée dans le document (FCFA, milliers, millions)
  unit_label text check (unit_label is null or char_length(unit_label) <= 40),
  -- Pages du PDF où les chiffres ont été lus
  pages text check (pages is null or char_length(pages) <= 80),
  -- Contrôles de cohérence (avertissements affichés à l'administrateur)
  warnings text[] not null default '{}',
  error text check (error is null or char_length(error) <= 300),
  model text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index company_financial_proposals_status_idx on public.company_financial_proposals (status, created_at desc);

alter table public.company_financial_proposals enable row level security;

create policy "propositions de comptes : administrateurs" on public.company_financial_proposals for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.company_financial_proposals from anon, authenticated;
grant select, update, delete on public.company_financial_proposals to authenticated;
