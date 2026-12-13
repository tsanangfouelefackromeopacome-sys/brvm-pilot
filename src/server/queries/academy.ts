import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { computeBadges } from "@/lib/academy/badges";
import { lessonExcerpt, lessonScore, questionKeywords } from "@/lib/academy/lesson-search";

export const COURSE_CATEGORY_LABEL: Record<string, string> = {
  comprendre_brvm: "Comprendre la BRVM",
  debuter_bourse: "Débuter en Bourse",
  comprendre_actions: "Comprendre les actions",
  comprendre_dividendes: "Comprendre les dividendes",
  lire_etats_financiers: "Lire les états financiers",
  analyser_entreprise: "Analyser une entreprise",
  construire_portefeuille: "Construire un portefeuille",
  gerer_risques: "Gérer les risques",
  sgi_opcvm: "SGI et OPCVM",
  comprendre_obligations: "Obligations",
  psychologie_investisseur: "Psychologie de l'investisseur",
  suivre_information: "Information officielle",
  methode_fondateur: "Méthode du fondateur",
};

export const COURSE_LEVEL_LABEL: Record<string, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export interface OutlineLesson {
  id: string;
  title: string;
  slug: string;
  durationMinutes: number;
  position: number;
  moduleId: string | null;
  locked: boolean;
}

/** Accès Premium vérifié en base (rôle ou abonnement actif) — même règle que la RLS. */
export const hasPremiumAccess = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("has_premium_access");
  return Boolean(data);
});

/** Plan d'un cours : titres visibles de tous les membres, contenu verrouillé si Premium sans accès. */
export const getCourseOutline = cache(async (courseId: string): Promise<OutlineLesson[]> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_course_outline", { p_course_id: courseId });
  return (data ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    slug: l.slug,
    durationMinutes: l.duration_minutes,
    position: l.lesson_position,
    moduleId: l.module_id,
    locked: l.locked,
  }));
});

/** Leçons terminées par l'utilisateur courant (RLS : uniquement les siennes). */
export const getCompletedLessonIds = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("learning_progress").select("lesson_id, completed_at");
  return new Map((data ?? []).map((r) => [r.lesson_id, r.completed_at]));
});

/** Tentatives de quiz de l'utilisateur courant, les plus récentes d'abord. */
export const getQuizAttempts = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("quiz_attempts")
    .select("id, quiz_id, score, total, passed, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  return data ?? [];
});

export interface CourseSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  level: string;
  isPremium: boolean;
  locked: boolean;
  lessonCount: number;
  durationMinutes: number;
  completedCount: number;
  progressPct: number;
}

/** Catalogue des cours publiés avec la progression de l'utilisateur. */
export const getCourseCatalog = cache(async (): Promise<CourseSummary[]> => {
  const supabase = await createClient();
  const { data: courses } = await supabase
    .from("courses")
    .select("id, slug, title, summary, category, level, is_premium, position")
    .eq("is_published", true)
    .order("position")
    .order("title");
  if (!courses?.length) return [];
  const [outlines, completed] = await Promise.all([
    Promise.all(courses.map((c) => getCourseOutline(c.id))),
    getCompletedLessonIds(),
  ]);
  return courses.map((c, i) => {
    const outline = outlines[i];
    const completedCount = outline.filter((l) => completed.has(l.id)).length;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      summary: c.summary,
      category: c.category,
      level: c.level,
      isPremium: c.is_premium,
      locked: outline.some((l) => l.locked),
      lessonCount: outline.length,
      durationMinutes: outline.reduce((s, l) => s + l.durationMinutes, 0),
      completedCount,
      progressPct: outline.length ? Math.round((completedCount / outline.length) * 100) : 0,
    };
  });
});

/** Synthèse de progression + badges (calculés à partir des données réelles). */
export const getAcademyStats = cache(async () => {
  const [catalog, attempts, completed] = await Promise.all([getCourseCatalog(), getQuizAttempts(), getCompletedLessonIds()]);
  const passedQuizIds = new Set(attempts.filter((a) => a.passed).map((a) => a.quiz_id));
  const perfectQuizIds = new Set(attempts.filter((a) => a.score === a.total).map((a) => a.quiz_id));
  const totalLessons = catalog.reduce((s, c) => s + c.lessonCount, 0);
  const coursesCompleted = catalog.filter((c) => c.lessonCount > 0 && c.completedCount === c.lessonCount).length;
  const input = {
    lessonsCompleted: completed.size,
    coursesCompleted,
    quizzesPassed: passedQuizIds.size,
    perfectQuizzes: perfectQuizIds.size,
  };
  return {
    ...input,
    totalLessons,
    totalCourses: catalog.length,
    overallPct: totalLessons ? Math.round((Math.min(completed.size, totalLessons) / totalLessons) * 100) : 0,
    badges: computeBadges(input),
  };
});

/** Cours complet par slug : modules, plan, quiz. */
export const getCourseBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id, slug, title, summary, category, level, is_premium, cover_url")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (!course) return null;
  const [{ data: modules }, outline, { data: quizzes }] = await Promise.all([
    supabase.from("course_modules").select("id, title, position").eq("course_id", course.id).order("position"),
    getCourseOutline(course.id),
    supabase
      .from("quizzes")
      .select("id, title, description, pass_score")
      .eq("course_id", course.id)
      .eq("is_published", true)
      .order("created_at"),
  ]);
  return { course, modules: modules ?? [], outline, quizzes: quizzes ?? [] };
});

/** Contenu d'une leçon — null si inexistante OU non accessible (RLS Premium). */
export const getLessonContent = cache(async (courseId: string, lessonSlug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("lessons")
    .select("id, title, slug, content, video_url, pdf_url, duration_minutes, module_id")
    .eq("course_id", courseId)
    .eq("slug", lessonSlug)
    .eq("is_published", true)
    .maybeSingle();
  return data;
});

/** Quiz + questions sans les bonnes réponses (RPC sécurisée). */
export const getQuizForPlay = cache(async (quizId: string) => {
  const supabase = await createClient();
  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id, title, description, pass_score, course_id")
    .eq("id", quizId)
    .eq("is_published", true)
    .maybeSingle();
  if (!quiz) return null;
  const { data: questions } = await supabase.rpc("get_quiz_questions", { p_quiz_id: quizId });
  return {
    quiz,
    questions: (questions ?? []).map((q) => ({ id: q.id, question: q.question, options: q.options })),
  };
});

/** Leçons favorites de l'utilisateur (ids). */
export const getFavoriteLessonIds = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("entity_id").eq("entity_type", "lesson");
  return new Set((data ?? []).map((f) => f.entity_id));
});

/**
 * Leçons de l'Académie en lien avec une question posée à l'assistant PILOT.
 * Les règles d'accès s'appliquent : un membre gratuit ne reçoit pas les leçons
 * des parcours Premium.
 */
export async function findLessonsForQuestion(question: string, limit = 3) {
  const words = questionKeywords(question);
  if (!words.length) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("lessons")
    .select("title, slug, content, course:courses!inner(title, slug, is_published)")
    .eq("is_published", true)
    .eq("course.is_published", true)
    .textSearch("search", words.join(" or "), { config: "french", type: "websearch" })
    .limit(12);
  return (data ?? [])
    .map((l) => ({ l, score: lessonScore(l.title, l.content, words) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ l }) => ({
      course: l.course.title,
      title: l.title,
      path: `/academie/${l.course.slug}/${l.slug}`,
      excerpt: lessonExcerpt(l.content, words),
    }));
}
