"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  courseSchema,
  lessonSchema,
  questionSchema,
  quizSchema,
  type CourseInput,
  type LessonInput,
  type QuestionInput,
  type QuizInput,
} from "@/lib/validation/academy-admin";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const INVALID: ActionResult = { ok: false, error: "Requête invalide." };
const idSchema = z.uuid();
const isId = (v: unknown): v is string => idSchema.safeParse(v).success;

function revalidateAcademy() {
  revalidatePath("/academie", "layout");
  revalidatePath("/admin/academie", "layout");
  revalidatePath("/tableau-de-bord");
}

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult<never> {
  return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(issues) };
}

// -----------------------------------------------------------------------------
// Cours
// -----------------------------------------------------------------------------

export async function saveCourseAction(id: string | null, input: CourseInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !isId(id)) return INVALID;
  const parsed = courseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const row = {
    title: v.title,
    slug: v.slug,
    category: v.category,
    level: v.level,
    summary: v.summary,
    // Seul le niveau Débutant est gratuit (la base applique la même règle)
    is_premium: v.level !== "debutant",
    is_published: v.isPublished,
    position: v.position,
  };
  const { data, error } = id
    ? await ctx.supabase.from("courses").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("courses").insert(row).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "Cet identifiant d'URL est déjà utilisé.", fieldErrors: { slug: ["Déjà utilisé par un autre cours."] } };
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "cours_modifie" : "cours_cree", "course", data.id, { titre: v.title, niveau: v.level, publie: v.isPublished, premium: v.level !== "debutant" });
  revalidateAcademy();
  return { ok: true, message: id ? "Cours mis à jour." : "Cours créé.", data: { id: data.id } };
}

export async function setCoursePublishedAction(id: string, published: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id) || typeof published !== "boolean") return INVALID;
  const { error } = await ctx.supabase.from("courses").update({ is_published: published }).eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, published ? "cours_publie" : "cours_depublie", "course", id);
  revalidateAcademy();
  return { ok: true, message: published ? "Cours publié." : "Cours retiré du catalogue." };
}

// -----------------------------------------------------------------------------
// Modules
// -----------------------------------------------------------------------------

const moduleSchema = z.object({ title: z.string().trim().min(2, "2 caractères minimum.").max(160, "160 caractères maximum.") });

export async function addModuleAction(courseId: string, input: { title: string }): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(courseId)) return INVALID;
  const parsed = moduleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { count } = await ctx.supabase.from("course_modules").select("id", { count: "exact", head: true }).eq("course_id", courseId);
  const { data, error } = await ctx.supabase
    .from("course_modules")
    .insert({ course_id: courseId, title: parsed.data.title, position: count ?? 0 })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Création du module impossible." };
  await logAdminAction(ctx, "module_cree", "course", courseId, { module: parsed.data.title });
  revalidateAcademy();
  return { ok: true, message: "Module ajouté." };
}

export async function deleteModuleAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id)) return INVALID;
  const { data, error } = await ctx.supabase.from("course_modules").delete().eq("id", id).select("course_id, title").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "module_supprime", "course", data.course_id, { module: data.title });
  revalidateAcademy();
  return { ok: true, message: "Module supprimé. Ses leçons sont conservées, sans module." };
}

// -----------------------------------------------------------------------------
// Leçons
// -----------------------------------------------------------------------------

export async function saveLessonAction(id: string | null, courseId: string, input: LessonInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(courseId) || (id !== null && !isId(id))) return INVALID;
  const parsed = lessonSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  if (v.moduleId) {
    const { data: mod } = await ctx.supabase.from("course_modules").select("course_id").eq("id", v.moduleId).maybeSingle();
    if (mod?.course_id !== courseId) return { ok: false, error: "Ce module n'appartient pas au cours.", fieldErrors: { moduleId: ["Module invalide."] } };
  }
  const row = {
    title: v.title,
    slug: v.slug,
    module_id: v.moduleId,
    content: v.content,
    video_url: v.videoUrl,
    pdf_url: v.pdfUrl,
    duration_minutes: v.durationMinutes,
    position: v.position,
    is_published: v.isPublished,
  };
  const { data, error } = id
    ? await ctx.supabase.from("lessons").update(row).eq("id", id).eq("course_id", courseId).select("id").single()
    : await ctx.supabase.from("lessons").insert({ ...row, course_id: courseId }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "Une leçon de ce cours utilise déjà cet identifiant.", fieldErrors: { slug: ["Déjà utilisé dans ce cours."] } };
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "lecon_modifiee" : "lecon_creee", "lesson", data.id, { titre: v.title, publiee: v.isPublished });
  revalidateAcademy();
  return { ok: true, message: id ? "Leçon mise à jour." : "Leçon créée.", data: { id: data.id } };
}

export async function deleteLessonAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id)) return INVALID;
  const { data, error } = await ctx.supabase.from("lessons").delete().eq("id", id).select("title").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "lecon_supprimee", "lesson", id, { titre: data.title });
  revalidateAcademy();
  return { ok: true, message: "Leçon supprimée." };
}

// -----------------------------------------------------------------------------
// Quiz et questions (les bonnes réponses ne sont lisibles que par l'administration)
// -----------------------------------------------------------------------------

export async function saveQuizAction(id: string | null, courseId: string, input: QuizInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(courseId) || (id !== null && !isId(id))) return INVALID;
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const row = { title: v.title, description: v.description, pass_score: v.passScore, is_published: v.isPublished };
  const { data, error } = id
    ? await ctx.supabase.from("quizzes").update(row).eq("id", id).eq("course_id", courseId).select("id").single()
    : await ctx.supabase.from("quizzes").insert({ ...row, course_id: courseId }).select("id").single();
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "quiz_modifie" : "quiz_cree", "quiz_question", data.id, { titre: v.title });
  revalidateAcademy();
  return { ok: true, message: id ? "Quiz mis à jour." : "Quiz créé.", data: { id: data.id } };
}

export async function deleteQuizAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id)) return INVALID;
  const { data, error } = await ctx.supabase.from("quizzes").delete().eq("id", id).select("title").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "quiz_supprime", "quiz_question", id, { titre: data.title });
  revalidateAcademy();
  return { ok: true, message: "Quiz supprimé, avec ses questions et les résultats associés." };
}

export async function saveQuestionAction(id: string | null, quizId: string, input: QuestionInput): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(quizId) || (id !== null && !isId(id))) return INVALID;
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const row = { question: v.question, options: v.options, correct_index: v.correctNumber - 1, explanation: v.explanation, position: v.position };
  const { data, error } = id
    ? await ctx.supabase.from("quiz_questions").update(row).eq("id", id).eq("quiz_id", quizId).select("id").single()
    : await ctx.supabase.from("quiz_questions").insert({ ...row, quiz_id: quizId }).select("id").single();
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "question_modifiee" : "question_creee", "quiz_question", data.id);
  revalidateAcademy();
  return { ok: true, message: id ? "Question mise à jour." : "Question ajoutée." };
}

export async function deleteQuestionAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id)) return INVALID;
  const { data, error } = await ctx.supabase.from("quiz_questions").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "question_supprimee", "quiz_question", id);
  revalidateAcademy();
  return { ok: true, message: "Question supprimée." };
}

export async function deleteCourseAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!isId(id)) return INVALID;
  const { data, error } = await ctx.supabase.from("courses").delete().eq("id", id).select("title").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "cours_supprime", "course", id, { titre: data.title });
  revalidateAcademy();
  return { ok: true, message: "Cours supprimé." };
}
