-- =============================================================================
-- BRVM PILOT · Académie en trois niveaux
-- =============================================================================
-- Demande de Roméo Pacôme Tsanang (15 décembre 2026) :
--   · Débutant      : gratuit
--   · Intermédiaire : réservé au Premium
--   · Expert        : réservé au Premium
-- Le caractère Premium d'un parcours découle désormais de son niveau : il est
-- fixé par la base (déclencheur + contrainte), quel que soit l'écran qui modifie
-- le parcours. Le contrôle d'accès aux leçons et aux quiz reste celui de la
-- migration 20261211000100 (RLS sur is_premium + has_premium_access()).

-- 1. Le niveau « avancé » devient « expert »
alter table public.courses drop constraint courses_level_check;
update public.courses set level = 'expert' where level = 'avance';
alter table public.courses add constraint courses_level_check check (level in ('debutant', 'intermediaire', 'expert'));

-- 2. Classement des treize parcours, dans l'ordre d'apprentissage
update public.courses c
set level = v.level, position = v.position
from (values
  ('comprendre-la-brvm', 'debutant', 1),
  ('debuter-en-bourse', 'debutant', 2),
  ('comprendre-les-actions', 'debutant', 3),
  ('comprendre-les-dividendes', 'debutant', 4),
  ('comprendre-sgi-et-opcvm', 'debutant', 5),
  ('methode-romeo-pacome', 'debutant', 6),
  ('comprendre-les-obligations', 'intermediaire', 7),
  ('psychologie-de-linvestisseur', 'intermediaire', 8),
  ('gerer-les-risques', 'intermediaire', 9),
  ('suivre-linformation-officielle', 'intermediaire', 10),
  ('lire-les-etats-financiers', 'expert', 11),
  ('analyser-une-entreprise', 'expert', 12),
  ('construire-un-portefeuille', 'expert', 13)
) as v (slug, level, position)
where c.slug = v.slug;

-- 3. Premium = Intermédiaire ou Expert
update public.courses set is_premium = (level <> 'debutant') where is_premium is distinct from (level <> 'debutant');
alter table public.courses add constraint courses_premium_by_level check (is_premium = (level <> 'debutant'));

create or replace function public.course_premium_from_level()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_premium := new.level <> 'debutant';
  return new;
end;
$$;

revoke all on function public.course_premium_from_level() from public, anon, authenticated;

create trigger courses_premium_from_level before insert or update of level, is_premium on public.courses
  for each row execute function public.course_premium_from_level();

-- 4. Offres : même règle, dite simplement (seules ces deux lignes sont remplacées)
update public.subscription_plans
set features = array_replace(features, 'Cours d''introduction de l''Académie', 'Académie : tous les parcours Débutant')
where code = 'gratuit';
update public.subscription_plans
set features = array_replace(features, 'Toute l''Académie (cours avancés)', 'Toute l''Académie : parcours Intermédiaire et Expert')
where code = 'premium';
