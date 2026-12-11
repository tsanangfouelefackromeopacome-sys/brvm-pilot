-- =============================================================================
-- BRVM PILOT — Migration 8 : sources d'actualités autorisées + messages de contact
-- =============================================================================
-- 1. Une source RSS déclarée par l'administration porte une catégorie par défaut.
--    Les articles importés arrivent en BROUILLON : un administrateur rédige un
--    résumé original et publie. Aucun article n'est republié automatiquement.
-- 2. Formulaire de contact : n'importe qui peut écrire, seule l'administration lit.
-- =============================================================================

alter table public.data_sources
  add column news_category text check (news_category is null or news_category in (
    'actualites_brvm', 'societes_cotees', 'resultats_financiers', 'dividendes',
    'economie_uemoa', 'marches_financiers', 'education_financiere'));

-- L'ancienne ligne générique « rss_autorise » (sans URL) est remplacée par des sources
-- déclarées une à une par l'administration.
delete from public.data_sources where code = 'rss_autorise' and url is null;

-- Une source RSS doit avoir une URL et une autorisation documentée
alter table public.data_sources
  add constraint data_sources_rss_autorisation check (
    provider <> 'rss_autorise' or (url is not null and char_length(license_note) >= 20));

-- -----------------------------------------------------------------------------
-- Messages de contact
-- -----------------------------------------------------------------------------
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  email text not null check (char_length(email) <= 200 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  subject text not null check (subject in (
    'question', 'compte', 'abonnement', 'donnees_personnelles', 'partenariat', 'autre')),
  message text not null check (char_length(message) between 20 and 3000),
  status text not null default 'nouveau' check (status in ('nouveau', 'traite', 'archive')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create index contact_messages_status_idx on public.contact_messages (status, created_at desc);

alter table public.contact_messages enable row level security;

-- Envoi : visiteur ou membre, uniquement un message neuf et à son propre nom
create policy "contact : envoi" on public.contact_messages for insert to anon, authenticated
  with check (
    status = 'nouveau' and handled_by is null and handled_at is null
    and (user_id is null or user_id = (select auth.uid()))
  );

-- Lecture et traitement : administration uniquement
create policy "contact : administration" on public.contact_messages for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
