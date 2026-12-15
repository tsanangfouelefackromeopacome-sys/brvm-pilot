-- =============================================================================
-- Acteurs agréés : corrections par l'administrateur et contrôle des liens
-- -----------------------------------------------------------------------------
-- 1. L'administrateur peut corriger le site, l'e-mail, le téléphone et l'adresse
--    d'un acteur quand la liste de l'AMF-UMOA n'est pas encore à jour. Sa
--    correction passe AVANT la valeur officielle et la lecture quotidienne de
--    l'AMF-UMOA ne la touche jamais (colonnes distinctes). Une correction vide
--    rend la valeur officielle.
-- 2. Chaque semaine, le lien du site affiché est ouvert : l'état (en ligne ou
--    en panne, avec la raison) est gardé pour l'administration.
-- Seules ces colonnes de correction sont modifiables, et seulement par un
-- administrateur (droit par colonne + RLS) : nom, type et agrément restent ceux
-- de l'AMF-UMOA.
-- =============================================================================

alter table public.market_actors
  add column website_hidden boolean not null default false,
  add column email_override text check (
    email_override is null
    or (char_length(email_override) <= 120 and email_override ~* '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$')
  ),
  add column phone_override text check (
    phone_override is null or (phone_override ~ '^[0-9+().,;/ -]{6,80}$' and phone_override ~ '([0-9].*){6}')
  ),
  add column head_office_override text check (
    head_office_override is null or char_length(head_office_override) between 3 and 240
  ),
  add column corrected_at timestamptz,
  add column corrected_by uuid references public.profiles (id) on delete set null,
  add column website_check_status text check (website_check_status in ('ok', 'erreur')),
  add column website_checked_at timestamptz,
  add column website_check_note text check (website_check_note is null or char_length(website_check_note) <= 160),
  add column website_failing_since timestamptz;

comment on column public.market_actors.website_verified is
  'Site vérifié ou corrigé par l''équipe BRVM PILOT : prioritaire sur le site publié par l''AMF-UMOA. Jamais modifié par la lecture quotidienne.';
comment on column public.market_actors.website_hidden is
  'Ne pas afficher le site publié par l''AMF-UMOA (adresse périmée ou en panne), faute de site corrigé.';
comment on column public.market_actors.website_check_status is 'Dernier contrôle du site affiché : ok ou erreur.';

create index market_actors_link_check_idx on public.market_actors (website_check_status) where is_active;

-- Date de vérification, auteur de la correction, et remise à zéro du contrôle
-- quand l'adresse affichée change.
create or replace function public.market_actors_corrections()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.website_verified is distinct from old.website_verified then
    new.website_verified_on := case when new.website_verified is null then null else current_date end;
  end if;
  if (new.website_verified, new.website_hidden, new.email_override, new.phone_override, new.head_office_override)
     is distinct from (old.website_verified, old.website_hidden, old.email_override, old.phone_override, old.head_office_override) then
    new.corrected_at := now();
    new.corrected_by := (select auth.uid());
  end if;
  if coalesce(new.website_verified, case when new.website_hidden then null else new.website end)
     is distinct from coalesce(old.website_verified, case when old.website_hidden then null else old.website end) then
    new.website_check_status := null;
    new.website_checked_at := null;
    new.website_check_note := null;
    new.website_failing_since := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.market_actors_corrections() from public, anon, authenticated;

create trigger market_actors_corrections
  before update on public.market_actors
  for each row execute function public.market_actors_corrections();

-- Écriture : administrateurs seulement, et seulement les colonnes de correction
create policy "acteurs agréés : corrections par un administrateur" on public.market_actors for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant update (website_verified, website_hidden, email_override, phone_override, head_office_override)
  on public.market_actors to authenticated;

-- Les 22 sites ajoutés par la migration précédente sont des corrections de l'équipe
update public.market_actors
set corrected_at = website_verified_on::timestamptz
where website_verified is not null and corrected_at is null;

-- Sites corrigés le 15 décembre 2026 (chaque adresse ouverte et lue) :
--   · NSIA Capital (ex NSIA Finances) : adresse donnée par le fondateur ; le site
--     annonce le changement de nom. L'AMF-UMOA publie encore biao.ci (ancien nom).
--   · BOA Capital Securities : le site de la SGI, au lieu de celui de la banque.
--   · Phoenix Capital Management : l'adresse publiée par l'AMF-UMOA ne répond plus.
update public.market_actors as m
set website_verified = v.url
from (values
  (27, 'https://nsiacapital.com'),
  (6, 'https://boacapitalsecurities.com'),
  (35, 'https://phoenixafricaholding.com/pcm')
) as v(amf_id, url)
where m.amf_id = v.amf_id;
