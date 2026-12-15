/**
 * Programme de l'Académie écrit en fichiers texte (content/academie/*.md),
 * puis transformé en SQL idempotent (scripts/academie-sql.mts).
 *
 * Format d'un fichier :
 *   ---                      (en-tête : slug, category, title, level, position, summary)
 *   @module Titre du module
 *   @lesson slug-de-la-lecon | Titre de la leçon
 *   …contenu Markdown…
 *   @quiz Titre du quiz | Description
 *   ? Question
 *   - Mauvaise réponse
 *   - [x] Bonne réponse
 *   = Explication
 */

/** Débutant : gratuit. Intermédiaire et Expert : réservés au Premium (règle fixée en base). */
export const CURRICULUM_LEVELS = ["debutant", "intermediaire", "expert"] as const;

export interface CurriculumLesson {
  slug: string;
  title: string;
  content: string;
  minutes: number;
  position: number;
  modulePosition: number;
}

export interface CurriculumQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface CurriculumQuiz {
  title: string;
  description: string;
  questions: CurriculumQuestion[];
}

export interface CurriculumCourse {
  slug: string;
  category: string;
  title: string;
  level: (typeof CURRICULUM_LEVELS)[number];
  position: number;
  summary: string;
  /** Déduit du niveau : seul le niveau Débutant est gratuit (la base applique la même règle). */
  premium: boolean;
  modules: { position: number; title: string }[];
  lessons: CurriculumLesson[];
  quizzes: CurriculumQuiz[];
}

const SLUG = /^[a-z0-9-]{2,80}$/;

/** Durée de lecture attentive (exemples, tableaux) : environ 130 mots par minute, 3 minutes au minimum. */
export function readingMinutes(text: string) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.ceil(words / 130));
}

export function parseCourseFile(source: string, file = "fichier"): CurriculumCourse {
  const text = source.replace(/\r\n/g, "\n");
  const head = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!head) throw new Error(`${file} : en-tête --- manquant`);
  const meta: Record<string, string> = {};
  for (const line of head[1].split("\n")) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (m) meta[m[1]] = m[2].trim();
  }
  for (const key of ["slug", "category", "title", "level", "position", "summary"]) {
    if (!meta[key]) throw new Error(`${file} : champ « ${key} » manquant`);
  }
  if (!SLUG.test(meta.slug)) throw new Error(`${file} : slug invalide`);
  if (!(CURRICULUM_LEVELS as readonly string[]).includes(meta.level)) throw new Error(`${file} : niveau invalide`);

  const course: CurriculumCourse = {
    slug: meta.slug,
    category: meta.category,
    title: meta.title,
    level: meta.level as CurriculumCourse["level"],
    position: Number(meta.position),
    summary: meta.summary,
    premium: meta.level !== "debutant",
    modules: [],
    lessons: [],
    quizzes: [],
  };

  let lesson: { slug: string; title: string; lines: string[] } | null = null;
  let quiz: CurriculumQuiz | null = null;
  let question: CurriculumQuestion | null = null;

  const closeLesson = () => {
    if (!lesson) return;
    if (!course.modules.length) throw new Error(`${file} : leçon « ${lesson.slug} » hors module`);
    const content = lesson.lines.join("\n").trim();
    course.lessons.push({
      slug: lesson.slug,
      title: lesson.title,
      content,
      minutes: readingMinutes(content),
      position: course.lessons.length + 1,
      modulePosition: course.modules.length,
    });
    lesson = null;
  };
  const closeQuestion = () => {
    if (!question || !quiz) return;
    if (question.correct < 0) throw new Error(`${file} : question sans bonne réponse : ${question.question}`);
    if (question.options.length < 2) throw new Error(`${file} : question avec moins de 2 réponses : ${question.question}`);
    quiz.questions.push(question);
    question = null;
  };

  for (const line of text.slice(head[0].length).split("\n")) {
    if (line.startsWith("@module ")) {
      closeLesson();
      course.modules.push({ position: course.modules.length + 1, title: line.slice(8).trim() });
      continue;
    }
    if (line.startsWith("@lesson ")) {
      closeLesson();
      const [slug, title] = line.slice(8).split("|").map((s) => s.trim());
      if (!SLUG.test(slug ?? "") || !title) throw new Error(`${file} : ligne @lesson invalide : ${line}`);
      lesson = { slug, title, lines: [] };
      continue;
    }
    if (line.startsWith("@quiz ")) {
      closeLesson();
      closeQuestion();
      const [title, description = ""] = line.slice(6).split("|").map((s) => s.trim());
      quiz = { title, description, questions: [] };
      course.quizzes.push(quiz);
      continue;
    }
    if (quiz) {
      if (line.startsWith("? ")) {
        closeQuestion();
        question = { question: line.slice(2).trim(), options: [], correct: -1, explanation: "" };
      } else if (question && line.startsWith("- [x] ")) {
        question.correct = question.options.length;
        question.options.push(line.slice(6).trim());
      } else if (question && line.startsWith("- ")) {
        question.options.push(line.slice(2).trim());
      } else if (question && line.startsWith("= ")) {
        question.explanation = line.slice(2).trim();
      } else if (line.trim()) {
        throw new Error(`${file} : ligne inattendue dans le quiz : ${line}`);
      }
      continue;
    }
    if (lesson) lesson.lines.push(line);
    else if (line.trim()) throw new Error(`${file} : texte hors leçon : ${line.slice(0, 60)}`);
  }
  closeLesson();
  closeQuestion();

  const slugs = new Set<string>();
  for (const l of course.lessons) {
    if (slugs.has(l.slug)) throw new Error(`${file} : leçon en double : ${l.slug}`);
    slugs.add(l.slug);
  }
  return course;
}

/* ------------------------------------------------------------------------- */
/* Génération SQL                                                             */
/* ------------------------------------------------------------------------- */

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

function dollar(s: string) {
  if (s.includes("$academie$")) throw new Error("Le texte contient le délimiteur $academie$");
  return `$academie$${s}$academie$`;
}

const arr = (items: string[]) => `array[${items.map(lit).join(", ")}]::text[]`;

/**
 * SQL idempotent : met à jour les cours, modules et leçons existants (mêmes identifiants,
 * la progression des membres est conservée) et ajoute les nouveaux.
 * Les réglages de l'administrateur (Premium, prix, publication) ne sont jamais modifiés.
 */
export function curriculumToSql(courses: CurriculumCourse[]) {
  const out: string[] = [];
  out.push(`create or replace function pg_temp.academie_module(p_course uuid, p_position int, p_title text)
returns uuid language plpgsql as $f$
declare v_id uuid;
begin
  select id into v_id from public.course_modules where course_id = p_course and position = p_position order by id limit 1;
  if v_id is null then
    insert into public.course_modules (course_id, title, position) values (p_course, p_title, p_position) returning id into v_id;
  else
    update public.course_modules set title = p_title where id = v_id;
  end if;
  return v_id;
end $f$;`);

  for (const c of courses) {
    out.push(`\n-- ${c.title}`);
    out.push(`insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values (${lit(c.category)}, ${lit(c.title)}, ${lit(c.slug)}, ${lit(c.summary)}, ${lit(c.level)}, ${c.position}, ${c.premium}, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;`);
    for (const m of c.modules) {
      out.push(`select pg_temp.academie_module((select id from public.courses where slug = ${lit(c.slug)}), ${m.position}, ${lit(m.title)});`);
    }
    for (const l of c.lessons) {
      out.push(`insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, ${lit(l.title)}, ${lit(l.slug)}, ${dollar(l.content)}, ${l.minutes}, ${l.position}, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = ${l.modulePosition}
where c.slug = ${lit(c.slug)}
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;`);
    }
    for (const q of c.quizzes) {
      out.push(`insert into public.quizzes (course_id, title, description, pass_score)
select c.id, ${lit(q.title)}, ${lit(q.description)}, 70 from public.courses c
where c.slug = ${lit(c.slug)} and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = ${lit(q.title)});`);
      out.push(`delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = ${lit(c.slug)} and z.title = ${lit(q.title)} order by z.created_at limit 1);`);
      const values = q.questions
        .map(
          (x, i) =>
            `  (${i + 1}, ${lit(x.question)}, ${arr(x.options)}, ${x.correct}, ${lit(x.explanation)})`,
        )
        .join(",\n");
      out.push(`insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = ${lit(c.slug)} and z.title = ${lit(q.title)} order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
${values}
) as v(position, question, options, correct, explanation);`);
    }
  }
  return out.join("\n");
}
