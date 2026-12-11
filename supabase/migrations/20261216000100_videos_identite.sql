-- =============================================================================
-- BRVM PILOT · Migration 11 : vidéos des réseaux sociaux et identité du fondateur
-- =============================================================================
-- 1. Vidéos publiées par Roméo Pacôme Tsanang Fouelefack sur ses réseaux
--    (TikTok, Facebook, YouTube, Instagram). L'administrateur colle le lien de
--    chaque nouvelle vidéo ; elle peut être associée à une citation ou à une
--    publication, sinon la vidéo active la plus récente est proposée.
--    Aucune vidéo n'est récupérée automatiquement sur les plateformes.
create table public.social_videos (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('tiktok', 'facebook', 'youtube', 'instagram')),
  url text not null unique check (
    char_length(url) <= 500
    and url ~* '^https://([a-z0-9-]+\.)*(tiktok\.com|facebook\.com|fb\.watch|youtube\.com|youtu\.be|instagram\.com)(/|$)'
  ),
  title text not null check (char_length(title) between 3 and 160),
  published_on date not null default current_date,
  is_active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index social_videos_recent_idx on public.social_videos (published_on desc, created_at desc) where is_active;

create trigger social_videos_updated_at before update on public.social_videos
  for each row execute function public.set_updated_at();

alter table public.social_videos enable row level security;

create policy "vidéos : lecture des vidéos actives" on public.social_videos for select
  using (is_active or (select public.is_admin()));
create policy "vidéos : écriture administrateur" on public.social_videos for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke truncate, trigger on public.social_videos from anon, authenticated;

-- 2. Vidéo associée à une citation ou à une publication (facultative)
alter table public.quotes add column video_id uuid references public.social_videos (id) on delete set null;
alter table public.inspiration_posts add column video_id uuid references public.social_videos (id) on delete set null;
create index quotes_video_idx on public.quotes (video_id) where video_id is not null;
create index inspiration_posts_video_idx on public.inspiration_posts (video_id) where video_id is not null;

-- 3. Statistique : clic vers une vidéo (mesure de la visibilité apportée aux réseaux)
alter table public.app_events drop constraint if exists app_events_event_type_check;
alter table public.app_events add constraint app_events_event_type_check check (event_type in
  ('vue_contenu', 'clic_ebook', 'clic_abonnement', 'partage', 'clic_accompagnement', 'clic_video'));

-- 4. Identité : le nom réel remplace le pseudonyme dans les contenus déjà créés
--    (sans effet sur une base neuve : les seeds utilisent déjà le nom réel).
update public.inspiration_categories
set name = 'Conseil de Roméo Pacôme Tsanang',
    description = 'Le conseil de la semaine de Roméo Pacôme Tsanang Fouelefack.'
where code = 'conseil_opulence';

update public.inspiration_posts
set source_label = 'Proposition à valider par Roméo Pacôme Tsanang Fouelefack'
where source_label = 'Proposition à valider par Mr L''Opulence';
