-- =============================================================================
-- BRVM PILOT — Migration 6 : accès Premium à l'Académie (contrôlé en base)
-- Les leçons et quiz des cours Premium ne sont lisibles qu'avec un accès Premium
-- (rôle premium/administrateur ou abonnement Premium/Expert actif).
-- =============================================================================

create or replace function public.has_premium_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.profiles p
           where p.id = (select auth.uid()) and not p.suspended and p.role in ('premium', 'administrateur'))
      or exists (
           select 1 from public.subscriptions s
           join public.subscription_plans sp on sp.id = s.plan_id
           where s.user_id = (select auth.uid())
             and s.status = 'active'
             and sp.code in ('premium', 'expert')
             and (s.starts_at is null or s.starts_at <= now())
             and (s.ends_at is null or s.ends_at > now()));
$$;

revoke all on function public.has_premium_access() from public, anon;
grant execute on function public.has_premium_access() to authenticated;

-- Leçons : contenu des cours Premium réservé aux comptes Premium
drop policy "leçons : lecture" on public.lessons;
create policy "leçons : lecture" on public.lessons for select to authenticated
  using (
    (select public.is_admin())
    or (is_published and exists (
          select 1 from public.courses c
          where c.id = course_id and c.is_published
            and (not c.is_premium or (select public.has_premium_access()))))
  );

-- Progression : on ne peut marquer comme terminée qu'une leçon que l'on peut lire
drop policy "progression : propriétaire" on public.learning_progress;
create policy "progression : lecture propriétaire" on public.learning_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy "progression : ajout propriétaire" on public.learning_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.lessons l where l.id = lesson_id));
create policy "progression : suppression propriétaire" on public.learning_progress for delete to authenticated
  using (user_id = (select auth.uid()));

-- Plan d'un cours (titres des leçons) visible de tous les membres, avec indicateur de verrouillage
create or replace function public.get_course_outline(p_course_id uuid)
returns table (id uuid, title text, slug text, duration_minutes smallint, lesson_position smallint, module_id uuid, locked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.title, l.slug, l.duration_minutes, l.position, l.module_id,
         (c.is_premium and not public.has_premium_access()) as locked
  from public.lessons l
  join public.courses c on c.id = l.course_id
  where l.course_id = p_course_id
    and l.is_published and c.is_published
    and (select auth.uid()) is not null
  order by l.position, l.id;
$$;

revoke all on function public.get_course_outline(uuid) from public, anon;
grant execute on function public.get_course_outline(uuid) to authenticated;

-- Quiz : questions (sans réponses) uniquement si le cours est accessible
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
  left join public.courses c on c.id = z.course_id
  where q.quiz_id = p_quiz_id
    and (select auth.uid()) is not null
    and (public.is_admin()
         or (z.is_published and (c.id is null or (c.is_published and (not c.is_premium or public.has_premium_access())))))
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
  v_course uuid;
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

  select pass_score, course_id into v_pass, v_course from public.quizzes where id = p_quiz_id and is_published;
  if not found then
    raise exception 'Quiz introuvable' using errcode = 'P0002';
  end if;
  if v_course is not null and exists (select 1 from public.courses c where c.id = v_course and c.is_premium)
     and not public.has_premium_access() then
    raise exception 'Ce quiz fait partie d''un cours Premium' using errcode = '42501';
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
