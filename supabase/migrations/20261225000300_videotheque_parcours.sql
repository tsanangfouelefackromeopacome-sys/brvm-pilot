-- Vidéothèque BRVM : chaînes de référence et parcours pour débuter.
--
-- 1. Trois chaînes de référence sur la BRVM, suivies dès l'installation (identifiants
--    vérifiés sur leurs pages YouTube publiques). Leurs vidéos passent par le filtre « BRVM ».
-- 2. Parcours : playlists YouTube choisies par l'administration (initiation, bases). Leurs
--    vidéos sont affichées dans l'ordre fixé par l'auteur de la playlist, comme des leçons,
--    sans filtre de mots-clés puisque la playlist a été choisie pour son contenu.

insert into public.video_channels (channel_id, title)
values
  ('UCiqy-M13SZnRQ9rWhKtwaLw', 'L''École de la Bourse (@lecoledelabourse)'),
  ('UCQdCHPxB1CFti0niqdK_5BQ', 'Richbourse (@RichbourseBRVM)'),
  ('UCucU14IcGMN4Rajv2QkD_nQ', 'Sika Finance TV (@sikafinancetv)')
on conflict (channel_id) do nothing;

alter table public.brvm_videos drop constraint brvm_videos_source_check;
alter table public.brvm_videos add constraint brvm_videos_source_check
  check (source in ('chaine', 'recherche', 'manuel', 'parcours'));

create table public.video_playlists (
  id uuid primary key default gen_random_uuid(),
  playlist_id text not null unique check (playlist_id ~ '^PL[A-Za-z0-9_-]{16,64}$'),
  title text not null check (char_length(title) between 3 and 150),
  channel_title text not null default '' check (char_length(channel_title) <= 120),
  -- Présentation courte rédigée par l'administration (ce que le parcours apprend)
  description text check (description is null or char_length(description) <= 300),
  position smallint not null default 100 check (position between 0 and 999),
  is_enabled boolean not null default true,
  last_checked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  created_at timestamptz not null default now()
);

create table public.video_playlist_items (
  playlist_id uuid not null references public.video_playlists (id) on delete cascade,
  video_id uuid not null references public.brvm_videos (id) on delete cascade,
  position smallint not null check (position between 0 and 999),
  primary key (playlist_id, video_id)
);
create index video_playlist_items_order_idx on public.video_playlist_items (playlist_id, position);
create index video_playlist_items_video_idx on public.video_playlist_items (video_id);

alter table public.video_playlists enable row level security;
alter table public.video_playlist_items enable row level security;

create policy "parcours vidéo : lecture des parcours actifs" on public.video_playlists for select to authenticated
  using (is_enabled or (select public.is_admin()));
create policy "parcours vidéo : administration" on public.video_playlists for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "parcours vidéo : lecture des vidéos des parcours actifs" on public.video_playlist_items for select to authenticated
  using (exists (
    select 1 from public.video_playlists p
    where p.id = video_playlist_items.playlist_id and (p.is_enabled or (select public.is_admin()))));
create policy "parcours vidéo : écriture administrateur" on public.video_playlist_items for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.video_playlists from anon;
revoke all on public.video_playlist_items from anon;
revoke truncate, trigger, references on public.video_playlists from authenticated;
revoke truncate, trigger, references on public.video_playlist_items from authenticated;

insert into public.video_playlists (playlist_id, title, channel_title, description, position)
values
  ('PLeMqfsSTczcGV_5ptAoj4jkoaHNQPFfwJ', 'Initiation BRVM', 'L''École de la Bourse',
   'Les bases en leçons courtes : la bourse, le marché primaire et secondaire, les actions et les obligations, le dividende, la plus-value.', 10),
  ('PLlNmxX71FV-hQAgfrPHmAA7ucrqta0oxn', 'Initiation aux investissements en bourse (BRVM)', 'Richbourse',
   'Un parcours complet pour débuter : épargner, définir son profil, choisir sa SGI, passer un ordre, comprendre ce qui fait varier les cours.', 20),
  ('PLlNmxX71FV-gvS8FuVtrG7lGSdKuJZVPM', 'Après l''initiation en bourse', 'Richbourse',
   'La suite du parcours précédent : les différentes manières d''investir et ce que la bourse peut rapporter.', 30)
on conflict (playlist_id) do nothing;
