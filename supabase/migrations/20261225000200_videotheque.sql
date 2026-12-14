-- =============================================================================
-- BRVM PILOT · Vidéothèque BRVM (vidéos YouTube qui parlent de la BRVM)
-- =============================================================================
-- Les vidéos sont trouvées automatiquement chaque heure :
--   · par le flux RSS public des chaînes suivies (dont celle du fondateur) ;
--   · par une recherche « BRVM » dans l'API YouTube, si la clé est configurée.
-- Seules des métadonnées publiques sont gardées (titre, chaîne, date, court
-- extrait). La lecture se fait dans le lecteur officiel de YouTube.

-- 1. Chaînes suivies
create table public.video_channels (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null unique check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  title text not null default '' check (char_length(title) <= 120),
  is_founder boolean not null default false,
  is_enabled boolean not null default true,
  last_checked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  -- Lecture complète de l'historique de la chaîne (API YouTube) déjà faite
  backfilled_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index video_channels_one_founder_idx on public.video_channels (is_founder) where is_founder;

-- 2. Vidéos
create table public.brvm_videos (
  id uuid primary key default gen_random_uuid(),
  youtube_id text not null unique check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(title) between 3 and 200),
  description text not null default '' check (char_length(description) <= 600),
  channel_id text check (channel_id is null or channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  channel_title text not null default '' check (char_length(channel_title) <= 120),
  published_at timestamptz not null,
  is_founder boolean not null default false,
  theme text not null default 'autres' check (theme in (
    'debuter', 'analyse', 'dividendes', 'strategie', 'fonds', 'obligations', 'operations', 'marche', 'autres')),
  -- Thème choisi par un administrateur : la collecte ne le modifie plus
  theme_locked boolean not null default false,
  source text not null check (source in ('chaine', 'recherche', 'manuel')),
  status text not null default 'visible' check (status in ('visible', 'masquee')),
  embeddable boolean not null default true,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  -- Dernière vérification auprès de YouTube (titre à jour, vidéo toujours en ligne)
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('french'::regconfig, public.search_unaccent(title || ' ' || channel_title || ' ' || description))) stored
);

create index brvm_videos_list_idx on public.brvm_videos (is_founder, published_at desc) where status = 'visible';
create index brvm_videos_theme_idx on public.brvm_videos (theme, published_at desc) where status = 'visible';
create index brvm_videos_checked_idx on public.brvm_videos (checked_at);
create index brvm_videos_search_idx on public.brvm_videos using gin (search);

create trigger brvm_videos_updated_at before update on public.brvm_videos
  for each row execute function public.set_updated_at();

-- 3. Droits : lecture par les membres connectés ; écriture par l'administration
--    (la collecte planifiée utilise la clé de service, hors RLS).
alter table public.video_channels enable row level security;
alter table public.brvm_videos enable row level security;

create policy "chaînes vidéo : administration" on public.video_channels for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "vidéothèque : lecture des vidéos visibles" on public.brvm_videos for select to authenticated
  using (status = 'visible' or (select public.is_admin()));
create policy "vidéothèque : écriture administrateur" on public.brvm_videos for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.video_channels from anon;
revoke all on public.brvm_videos from anon;
revoke truncate, trigger, references on public.video_channels from authenticated;
revoke truncate, trigger, references on public.brvm_videos from authenticated;

-- 4. Chaîne du fondateur (identifiant public de @MrLopulence)
insert into public.video_channels (channel_id, title, is_founder)
values ('UC0e442RfqOmEntsPWsASx6A', 'Roméo Pacôme Tsanang (@MrLopulence)', true)
on conflict (channel_id) do update set is_founder = true;
