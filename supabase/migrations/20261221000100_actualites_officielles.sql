-- =============================================================================
-- BRVM PILOT — Migration 21 : actualités officielles automatiques et recherche
-- -----------------------------------------------------------------------------
-- * Collecte automatique, plusieurs fois par jour, des publications officielles
--   gratuites de la BRVM (brvm.org : communiqués, convocations, avis, actualités)
--   et de l'AMF-UMOA (amf-umoa.org : actualités, communiqués, réglementation).
--   Repris : titre, date, société, court extrait officiel et lien vers l'original.
-- * Nouvelle catégorie « Réglementation ».
-- * Recherche plein texte (sans tenir compte des accents) dans les actualités.
-- * Annuaire des sociétés cotées : coordonnées publiées par la BRVM.
-- * Liste des acteurs agréés par l'AMF-UMOA (SGI, sociétés de gestion…).
-- * Les actualités d'exemple (démonstration) sont supprimées.
-- =============================================================================

create extension if not exists unaccent with schema extensions;

-- Version figée d'unaccent, utilisable dans une colonne calculée et un index
create or replace function public.search_unaccent(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, ''));
$$;

-- -----------------------------------------------------------------------------
-- Actualités
-- -----------------------------------------------------------------------------
alter table public.news_articles drop constraint news_articles_category_check;
alter table public.news_articles add constraint news_articles_category_check check (category in (
  'actualites_brvm', 'societes_cotees', 'resultats_financiers', 'dividendes',
  'economie_uemoa', 'marches_financiers', 'education_financiere', 'reglementation'));

alter table public.data_sources drop constraint data_sources_news_category_check;
alter table public.data_sources add constraint data_sources_news_category_check check (news_category is null or news_category in (
  'actualites_brvm', 'societes_cotees', 'resultats_financiers', 'dividendes',
  'economie_uemoa', 'marches_financiers', 'education_financiere', 'reglementation'));

alter table public.news_articles
  add column issuer text check (issuer is null or char_length(issuer) between 2 and 120),
  add column company_id uuid references public.companies (id) on delete set null,
  add column document_url text check (document_url is null or document_url ~* '^https://'),
  add column doc_type text check (doc_type is null or doc_type in (
    'communique', 'convocation_ag', 'projet_resolution', 'franchissement_seuil', 'changement_dirigeants',
    'notation', 'avis_brvm', 'actualite_brvm', 'actualite_amf', 'communique_amf', 'rapport_amf', 'reglementation_amf')),
  add column search tsvector generated always as (
    to_tsvector('french'::regconfig, public.search_unaccent(
      title || ' ' || coalesce(issuer, '') || ' ' || summary || ' ' || source_name))) stored;

create index news_articles_search_idx on public.news_articles using gin (search);

-- Index unique complet (les valeurs vides restent permises) : utilisable par « on conflict (original_url) »
drop index public.news_articles_url_idx;
create unique index news_articles_url_idx on public.news_articles (original_url);
create index news_articles_company_idx on public.news_articles (company_id, published_at desc) where company_id is not null;

-- Les exemples de démonstration laissent place aux publications officielles
delete from public.news_articles where is_demo;

-- -----------------------------------------------------------------------------
-- Publications des sociétés (fiche société) : un document officiel n'est enregistré qu'une fois
-- -----------------------------------------------------------------------------
create unique index company_publications_url_idx on public.company_publications (url);

-- -----------------------------------------------------------------------------
-- Coordonnées des sociétés cotées (annuaire publié par la BRVM)
-- -----------------------------------------------------------------------------
alter table public.companies
  add column head_office text check (head_office is null or char_length(head_office) <= 240),
  add column phone text check (phone is null or char_length(phone) <= 80),
  add column email text check (email is null or (char_length(email) <= 200 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  add column brvm_url text check (brvm_url is null or brvm_url ~* '^https://www\.brvm\.org/'),
  add column profile_synced_at timestamptz;

-- -----------------------------------------------------------------------------
-- Acteurs agréés par l'AMF-UMOA (personnes morales uniquement)
-- -----------------------------------------------------------------------------
create table public.market_actors (
  id uuid primary key default gen_random_uuid(),
  amf_id integer not null unique,
  name text not null check (char_length(name) between 2 and 200),
  type_label text not null check (char_length(type_label) between 2 and 120),
  country text check (country is null or char_length(country) <= 60),
  legal_form text check (legal_form is null or char_length(legal_form) <= 60),
  approval_ref text check (approval_ref is null or char_length(approval_ref) <= 60),
  approval_date date,
  head_office text check (head_office is null or char_length(head_office) <= 240),
  phone text check (phone is null or char_length(phone) <= 80),
  is_active boolean not null default true,
  synced_at timestamptz not null default now()
);

create index market_actors_type_idx on public.market_actors (type_label, name);

alter table public.market_actors enable row level security;
-- Lecture pour tous ; écriture réservée à la tâche planifiée (clé de service, hors RLS)
create policy "acteurs agréés : lecture" on public.market_actors for select using (true);

grant select on public.market_actors to anon, authenticated;
revoke insert, update, delete on public.market_actors from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Sources déclarées
-- -----------------------------------------------------------------------------
insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, url, license_note, news_category)
values
  ('brvm_publications', 'Publications officielles de la BRVM (brvm.org)', 'actualites', 'publication_officielle', false, true, 'non_configure',
   'https://www.brvm.org/fr/emetteurs/type-annonces/communiques',
   'Annonces publiques gratuites de la BRVM : seuls le titre, la date, la société et le lien vers le document officiel sont repris. Collecte respectant le robots.txt (10 s entre deux pages).',
   'societes_cotees'),
  ('amf_umoa', 'Autorité des Marchés Financiers de l''UMOA (amf-umoa.org)', 'actualites', 'publication_officielle', false, true, 'non_configure',
   'https://www.amf-umoa.org/actualities',
   'Publications publiques de l''AMF-UMOA : titre, date, court résumé officiel et lien vers le texte original. Acteurs agréés : personnes morales uniquement.',
   'marches_financiers')
on conflict (code) do nothing;
