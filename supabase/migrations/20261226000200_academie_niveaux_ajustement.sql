-- =============================================================================
-- BRVM PILOT · Académie : ajustement des niveaux (demande de Roméo, 15 décembre 2026)
-- =============================================================================
--   · « Comprendre les obligations » passe en Débutant (gratuit) ;
--   · « La méthode de Roméo Pacôme » passe en Intermédiaire (Premium).
-- Le caractère Premium suit le niveau (déclencheur de la migration 20261226000100).
update public.courses c
set level = v.level, position = v.position
from (values
  ('comprendre-les-obligations', 'debutant', 6),
  ('methode-romeo-pacome', 'intermediaire', 7)
) as v (slug, level, position)
where c.slug = v.slug;
