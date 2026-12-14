-- =============================================================================
-- BRVM PILOT · Acteurs agréés : coordonnées publiques, avis et étoiles des membres
-- =============================================================================
-- 1. Coordonnées publiées par l'AMF-UMOA dans sa liste des acteurs agréés.
--    Seules les adresses génériques de la société sont reprises (pas l'adresse
--    nominative d'un salarié, ni une messagerie personnelle) : voir amf.ts.
alter table public.market_actors
  add column email text check (
    email is null or (char_length(email) <= 120 and email ~* '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$')
  ),
  add column website text check (
    website is null or (char_length(website) <= 200 and website ~* '^https?://[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/[^\s]*)?$')
  );

-- 2. Avis des membres : une note de 1 à 5 étoiles par membre et par acteur,
--    avec un commentaire facultatif.
--    · Les étoiles comptent tout de suite dans la moyenne (sauf avis rejeté).
--    · Le commentaire n'est montré aux autres membres qu'après relecture par un
--      administrateur ; il repasse en relecture à chaque modification.
--    · Les avis sont anonymes pour les autres membres (ni nom ni identifiant).
create table public.actor_reviews (
  actor_id uuid not null references public.market_actors (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) between 3 and 800),
  status text not null default 'en_attente' check (status in ('en_attente', 'publie', 'rejete')),
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (actor_id, user_id)
);

create index actor_reviews_user_idx on public.actor_reviews (user_id);
create index actor_reviews_moderation_idx on public.actor_reviews (updated_at) where comment is not null and status = 'en_attente';

-- Un membre ne choisit ni le statut ni la date ; un administrateur qui modère
-- l'avis d'un autre membre ne change que son statut.
create or replace function public.actor_reviews_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Tâches serveur (clé de service) : aucune réécriture
  if (select auth.role()) = 'service_role' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is distinct from (select auth.uid()) and (select public.is_admin()) then
    new.actor_id := old.actor_id;
    new.user_id := old.user_id;
    new.rating := old.rating;
    new.comment := old.comment;
    new.created_at := old.created_at;
    new.updated_at := old.updated_at;
    if new.status is distinct from old.status then
      new.moderated_by := (select auth.uid());
      new.moderated_at := now();
    else
      new.moderated_by := old.moderated_by;
      new.moderated_at := old.moderated_at;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'en_attente';
    new.moderated_by := null;
    new.moderated_at := null;
    new.created_at := now();
  else
    new.actor_id := old.actor_id;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if new.comment is distinct from old.comment then
      new.status := 'en_attente';
      new.moderated_by := null;
      new.moderated_at := null;
    else
      new.status := old.status;
      new.moderated_by := old.moderated_by;
      new.moderated_at := old.moderated_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger actor_reviews_guard before insert or update on public.actor_reviews
  for each row execute function public.actor_reviews_guard();

alter table public.actor_reviews enable row level security;

create policy "avis acteurs : lecture de ses avis" on public.actor_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "avis acteurs : ajout par un membre actif" on public.actor_reviews for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and not p.suspended)
    and exists (select 1 from public.market_actors a where a.id = actor_id and a.is_active)
  );
create policy "avis acteurs : modification de son avis ou modération" on public.actor_reviews for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "avis acteurs : suppression de son avis ou modération" on public.actor_reviews for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.actor_reviews from anon;
revoke truncate, trigger, references on public.actor_reviews from authenticated;

-- 3. Lecture publique (membres connectés) : moyennes et commentaires relus, sans
--    l'identité de leurs auteurs. Les avis des comptes suspendus ne comptent pas.
create or replace function public.actor_rating_summary()
returns table (actor_id uuid, reviews integer, average numeric, stars integer[])
language sql
stable
security definer
set search_path = ''
as $$
  select r.actor_id,
         count(*)::integer,
         round(avg(r.rating), 2),
         array[
           count(*) filter (where r.rating = 1),
           count(*) filter (where r.rating = 2),
           count(*) filter (where r.rating = 3),
           count(*) filter (where r.rating = 4),
           count(*) filter (where r.rating = 5)
         ]::integer[]
  from public.actor_reviews r
  join public.profiles p on p.id = r.user_id and not p.suspended
  where r.status <> 'rejete'
  group by r.actor_id;
$$;

create or replace function public.actor_public_reviews(p_actor uuid, p_limit integer default 20)
returns table (rating smallint, comment text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rating, r.comment, r.updated_at
  from public.actor_reviews r
  join public.profiles p on p.id = r.user_id and not p.suspended
  where r.actor_id = p_actor and r.status = 'publie' and r.comment is not null
  order by r.updated_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Supabase accorde par défaut l'exécution à anon : on la retire explicitement.
revoke all on function public.actor_rating_summary() from public, anon;
revoke all on function public.actor_public_reviews(uuid, integer) from public, anon;
revoke all on function public.actor_reviews_guard() from public, anon, authenticated;
grant execute on function public.actor_rating_summary() to authenticated;
grant execute on function public.actor_public_reviews(uuid, integer) to authenticated;
