-- =============================================================================
-- Académie : trois nouveaux parcours (obligations, psychologie de l'investisseur,
-- information officielle). Le programme lui-même est dans la migration suivante.
-- =============================================================================

alter table public.courses drop constraint courses_category_check;
alter table public.courses add constraint courses_category_check check (category in (
  'comprendre_brvm', 'debuter_bourse', 'comprendre_actions', 'comprendre_dividendes',
  'lire_etats_financiers', 'analyser_entreprise', 'construire_portefeuille',
  'gerer_risques', 'sgi_opcvm', 'comprendre_obligations', 'psychologie_investisseur',
  'suivre_information'));
