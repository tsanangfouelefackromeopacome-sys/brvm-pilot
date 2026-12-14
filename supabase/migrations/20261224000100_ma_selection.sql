-- Ma sélection : secteurs suivis par chaque membre.
-- Les sociétés suivies restent dans watchlists / watchlist_items (étoile « Suivre »).
create table public.watched_sectors (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  sector text not null check (char_length(sector) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, sector)
);

alter table public.watched_sectors enable row level security;

create policy "secteurs suivis : lecture par le propriétaire" on public.watched_sectors
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Ajout limité aux secteurs réellement présents dans le référentiel des sociétés cotées
create policy "secteurs suivis : ajout par le propriétaire" on public.watched_sectors
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.companies c where c.sector = watched_sectors.sector)
  );

create policy "secteurs suivis : retrait par le propriétaire" on public.watched_sectors
  for delete to authenticated
  using (user_id = (select auth.uid()));
