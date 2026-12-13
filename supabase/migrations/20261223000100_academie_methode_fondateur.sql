-- =============================================================================
-- Académie : treizième parcours, « La méthode de Roméo Pacôme », tiré du livre
-- et de la formation du fondateur. Le contenu est dans la migration suivante.
-- =============================================================================

alter table public.courses drop constraint courses_category_check;
alter table public.courses add constraint courses_category_check check (category in (
  'comprendre_brvm', 'debuter_bourse', 'comprendre_actions', 'comprendre_dividendes',
  'lire_etats_financiers', 'analyser_entreprise', 'construire_portefeuille',
  'gerer_risques', 'sgi_opcvm', 'comprendre_obligations', 'psychologie_investisseur',
  'suivre_information', 'methode_fondateur'));

-- Recherche plein texte dans les leçons : l'assistant PILOT s'appuie sur les leçons
-- que le membre peut lire (la politique RLS des leçons s'applique).
alter table public.lessons
  add column search tsvector generated always as (
    to_tsvector('french'::regconfig, public.search_unaccent(title || ' ' || content))) stored;

create index lessons_search_idx on public.lessons using gin (search);
