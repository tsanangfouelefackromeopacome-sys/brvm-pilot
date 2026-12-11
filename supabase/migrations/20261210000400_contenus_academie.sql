-- =============================================================================
-- BRVM PILOT — Migration 4 : Inspiration, lexique, Académie, actualités
-- =============================================================================

-- -----------------------------------------------------------------------------
-- BRVM Inspiration
-- -----------------------------------------------------------------------------
create table public.inspiration_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]{3,40}$'),
  name text not null,
  description text not null default '',
  -- Jour du calendrier éditorial (1 = lundi … 7 = dimanche), null si hors calendrier
  weekday smallint check (weekday is null or weekday between 1 and 7),
  position smallint not null default 0
);

create table public.inspiration_posts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.inspiration_categories (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 10 and 5000),
  -- Un auteur n'est affiché que s'il est vérifié (jamais d'attribution non sourcée)
  author_name text check (author_name is null or char_length(author_name) <= 120),
  author_verified boolean not null default false,
  source_label text not null default '',
  source_url text check (source_url is null or source_url ~* '^https?://'),
  image_url text check (image_url is null or image_url ~* '^(https?://|/)'),
  publish_date date not null default current_date,
  status text not null default 'brouillon' check (status in ('brouillon', 'programme', 'publie', 'depublie')),
  ai_generated boolean not null default false,
  validated_by uuid references public.profiles (id) on delete set null,
  validated_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (author_name is null or author_verified),
  -- Une suggestion IA ne peut être publiée qu'après validation humaine
  check (not ai_generated or status in ('brouillon', 'depublie') or validated_by is not null)
);

create index inspiration_posts_publish_idx on public.inspiration_posts (status, publish_date desc);
create index inspiration_posts_category_idx on public.inspiration_posts (category_id, publish_date desc);
create trigger inspiration_posts_updated_at before update on public.inspiration_posts
  for each row execute function public.set_updated_at();

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 10 and 600),
  author_name text check (author_name is null or char_length(author_name) <= 120),
  author_verified boolean not null default false,
  source_label text not null default '',
  source_url text check (source_url is null or source_url ~* '^https?://'),
  category text not null default 'investissement'
    check (category in ('investissement', 'patience', 'discipline', 'epargne', 'education', 'motivation')),
  scheduled_for date unique,
  is_published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (author_name is null or (author_verified and char_length(source_label) > 0))
);

create table public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null unique check (char_length(term) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  simple_definition text not null check (char_length(simple_definition) between 10 and 600),
  detailed_explanation text not null default '',
  example text not null default '',
  brvm_application text not null default '',
  related_terms text[] not null default '{}',
  show_ebook_promo boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger glossary_terms_updated_at before update on public.glossary_terms
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Académie
-- -----------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in (
    'comprendre_brvm', 'debuter_bourse', 'comprendre_actions', 'comprendre_dividendes',
    'lire_etats_financiers', 'analyser_entreprise', 'construire_portefeuille',
    'gerer_risques', 'sgi_opcvm')),
  title text not null check (char_length(title) between 3 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  summary text not null default '' check (char_length(summary) <= 400),
  level text not null default 'debutant' check (level in ('debutant', 'intermediaire', 'avance')),
  cover_url text check (cover_url is null or cover_url ~* '^(https?://|/)'),
  is_premium boolean not null default false,
  price_fcfa integer check (price_fcfa is null or price_fcfa >= 0),
  is_published boolean not null default false,
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger courses_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  position smallint not null default 0
);

create index course_modules_course_idx on public.course_modules (course_id, position);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  module_id uuid references public.course_modules (id) on delete set null,
  title text not null check (char_length(title) between 2 and 160),
  slug text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  content text not null default '',
  video_url text check (video_url is null or video_url ~* '^https://'),
  pdf_url text check (pdf_url is null or pdf_url ~* '^(https://|/)'),
  duration_minutes smallint not null default 5 check (duration_minutes between 1 and 600),
  position smallint not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slug)
);

create index lessons_course_idx on public.lessons (course_id, position);
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses (id) on delete cascade,
  lesson_id uuid references public.lessons (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  description text not null default '',
  pass_score smallint not null default 70 check (pass_score between 0 and 100),
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question text not null check (char_length(question) between 5 and 500),
  options text[] not null check (array_length(options, 1) between 2 and 6),
  correct_index smallint not null check (correct_index >= 0),
  explanation text not null default '',
  position smallint not null default 0,
  check (correct_index < array_length(options, 1))
);

create index quiz_questions_quiz_idx on public.quiz_questions (quiz_id, position);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  score smallint not null check (score >= 0),
  total smallint not null check (total > 0),
  passed boolean not null,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (score <= total)
);

create index quiz_attempts_user_idx on public.quiz_attempts (user_id, created_at desc);

create table public.learning_progress (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- -----------------------------------------------------------------------------
-- Actualités (résumés + lien vers la source ; aucune reprise intégrale)
-- -----------------------------------------------------------------------------
create table public.news_articles (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in (
    'actualites_brvm', 'societes_cotees', 'resultats_financiers', 'dividendes',
    'economie_uemoa', 'marches_financiers', 'education_financiere')),
  title text not null check (char_length(title) between 5 and 200),
  source_name text not null check (char_length(source_name) between 2 and 120),
  original_url text check (original_url is null or original_url ~* '^https?://'),
  summary text not null check (char_length(summary) between 10 and 800),
  published_at timestamptz not null,
  status text not null default 'brouillon' check (status in ('brouillon', 'publie', 'archive')),
  data_source_id uuid references public.data_sources (id) on delete set null,
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Un article réel doit toujours pointer vers sa source originale
  check (is_demo or original_url is not null)
);

create unique index news_articles_url_idx on public.news_articles (original_url) where original_url is not null;
create index news_articles_published_idx on public.news_articles (status, published_at desc);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.inspiration_categories enable row level security;
alter table public.inspiration_posts enable row level security;
alter table public.quotes enable row level security;
alter table public.glossary_terms enable row level security;
alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.lessons enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.learning_progress enable row level security;
alter table public.news_articles enable row level security;

create policy "catégories : lecture" on public.inspiration_categories for select using (true);
create policy "catégories : admin" on public.inspiration_categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "publications : lecture des contenus publiés" on public.inspiration_posts for select
  using (status in ('publie', 'programme') and publish_date <= current_date or (select public.is_admin()));
create policy "publications : admin" on public.inspiration_posts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "citations : lecture" on public.quotes for select
  using (is_published or (select public.is_admin()));
create policy "citations : admin" on public.quotes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "lexique : lecture" on public.glossary_terms for select
  using (is_published or (select public.is_admin()));
create policy "lexique : admin" on public.glossary_terms for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "cours : lecture" on public.courses for select
  using (is_published or (select public.is_admin()));
create policy "cours : admin" on public.courses for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "modules : lecture" on public.course_modules for select
  using (exists (select 1 from public.courses c where c.id = course_id
                 and (c.is_published or (select public.is_admin()))));
create policy "modules : admin" on public.course_modules for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "leçons : lecture" on public.lessons for select to authenticated
  using ((is_published and exists (select 1 from public.courses c where c.id = course_id and c.is_published))
         or (select public.is_admin()));
create policy "leçons : admin" on public.lessons for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "quiz : lecture" on public.quizzes for select to authenticated
  using (is_published or (select public.is_admin()));
create policy "quiz : admin" on public.quizzes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Les bonnes réponses ne sont JAMAIS exposées : seule l'administration lit la table.
create policy "questions : admin" on public.quiz_questions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "tentatives : lecture propriétaire" on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));

create policy "progression : propriétaire" on public.learning_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "actualités : lecture" on public.news_articles for select
  using (status = 'publie' or (select public.is_admin()));
create policy "actualités : admin" on public.news_articles for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Quiz : lecture des questions sans réponse + correction côté base
-- -----------------------------------------------------------------------------
create or replace function public.get_quiz_questions(p_quiz_id uuid)
returns table (id uuid, question text, options text[], qposition smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id, q.question, q.options, q.position
  from public.quiz_questions q
  join public.quizzes z on z.id = q.quiz_id
  where q.quiz_id = p_quiz_id
    and (z.is_published or public.is_admin())
    and (select auth.uid()) is not null
  order by q.position, q.id;
$$;

create or replace function public.submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_total int;
  v_score int := 0;
  v_pass smallint;
  v_details jsonb := '[]'::jsonb;
  r record;
  v_answer int;
begin
  if v_user is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Format de réponses invalide' using errcode = '22023';
  end if;

  select pass_score into v_pass from public.quizzes where id = p_quiz_id and is_published;
  if not found then
    raise exception 'Quiz introuvable' using errcode = 'P0002';
  end if;

  select count(*) into v_total from public.quiz_questions where quiz_id = p_quiz_id;
  if v_total = 0 then
    raise exception 'Ce quiz ne contient aucune question' using errcode = '22023';
  end if;

  for r in
    select q.id, q.correct_index, q.explanation, q.options
    from public.quiz_questions q where q.quiz_id = p_quiz_id order by q.position, q.id
  loop
    v_answer := case when p_answers ? r.id::text and jsonb_typeof(p_answers -> r.id::text) = 'number'
                     then (p_answers ->> r.id::text)::int else null end;
    if v_answer = r.correct_index then
      v_score := v_score + 1;
    end if;
    v_details := v_details || jsonb_build_object(
      'question_id', r.id,
      'answer', v_answer,
      'correct_index', r.correct_index,
      'correct', v_answer = r.correct_index,
      'explanation', r.explanation
    );
  end loop;

  insert into public.quiz_attempts (user_id, quiz_id, score, total, passed, answers)
  values (v_user, p_quiz_id, v_score, v_total, (v_score * 100 / v_total) >= v_pass, v_details);

  return jsonb_build_object(
    'score', v_score,
    'total', v_total,
    'passed', (v_score * 100 / v_total) >= v_pass,
    'pass_score', v_pass,
    'details', v_details
  );
end;
$$;

revoke all on function public.get_quiz_questions(uuid) from public, anon;
revoke all on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.get_quiz_questions(uuid) to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;
