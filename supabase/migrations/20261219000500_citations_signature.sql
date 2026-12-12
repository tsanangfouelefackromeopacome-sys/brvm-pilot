-- =============================================================================
-- BRVM PILOT · Migration 18 : citations signées par le fondateur
-- =============================================================================
-- 1. Les citations originales de la plateforme portent la signature de
--    Roméo Pacôme Tsanang (à sa demande) au lieu de « Équipe BRVM PILOT ».
--    Les citations d'autres auteurs restent soumises à la vérification de la source.
-- 2. Date de dernière modification : l'image de la citation (carte à télécharger)
--    est régénérée dès que le texte ou la signature change.

alter table public.quotes add column updated_at timestamptz not null default now();

create trigger quotes_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();

update public.quotes
set author_name = 'Roméo Pacôme Tsanang',
    author_verified = true,
    source_label = 'Citation originale de Roméo Pacôme Tsanang'
where author_name = 'Équipe BRVM PILOT';
