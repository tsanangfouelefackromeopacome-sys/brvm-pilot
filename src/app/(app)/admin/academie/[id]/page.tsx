import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AddModuleForm,
  CourseEditorDialog,
  LessonEditorDialog,
  QuestionEditorDialog,
  QuizEditorDialog,
} from "@/components/admin/academy-editors";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { deleteLessonAction, deleteModuleAction, deleteQuestionAction, deleteQuizAction } from "@/server/actions/admin/academy";

export const metadata: Metadata = { title: "Cours · Administration" };

export default async function AdminCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: course }, { data: modules }, { data: lessons }, { data: quizzes }] = await Promise.all([
    supabase.from("courses").select("id, title, slug, category, level, summary, is_premium, is_published, position").eq("id", id).maybeSingle(),
    supabase.from("course_modules").select("id, title, position").eq("course_id", id).order("position"),
    supabase
      .from("lessons")
      .select("id, title, slug, module_id, content, video_url, pdf_url, duration_minutes, position, is_published")
      .eq("course_id", id)
      .order("position"),
    supabase
      .from("quizzes")
      .select("id, title, description, pass_score, is_published, quiz_questions(id, question, options, correct_index, explanation, position)")
      .eq("course_id", id)
      .order("created_at"),
  ]);
  if (!course) notFound();
  const moduleTitle = new Map((modules ?? []).map((m) => [m.id, m.title]));
  const nextLessonPosition = Math.max(0, ...(lessons ?? []).map((l) => l.position + 1));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link data-back-link href="/admin/academie" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Tous les cours
          </Link>
          <h2 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">
            {course.title}
            <Badge variant="outline" className={course.is_published ? "border-positive/40 text-positive" : "text-muted-foreground"}>
              {course.is_published ? "Publié" : "Brouillon"}
            </Badge>
            {course.is_premium && (
              <Badge variant="outline" className="border-gold/40 text-gold-text">
                Premium
              </Badge>
            )}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {course.is_published && (
            <Link href={`/academie/${course.slug}`} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:bg-muted">
              Voir côté membre <ExternalLink className="size-3" aria-hidden />
            </Link>
          )}
          <CourseEditorDialog course={course} />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SectionCard title="Leçons" description={`${lessons?.length ?? 0} leçon(s)`} action={<LessonEditorDialog courseId={course.id} modules={modules ?? []} nextPosition={nextLessonPosition} />}>
          {lessons?.length ? (
            <ul className="divide-y">
              {lessons.map((l, index) => (
                <li key={l.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      <span className="tabular mr-1.5 text-muted-foreground">{index + 1}.</span>
                      {l.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {l.module_id ? moduleTitle.get(l.module_id) : "Sans module"} · {l.duration_minutes} min
                      {l.video_url && " · vidéo"}
                      {l.pdf_url && " · PDF"}
                      {!l.is_published && " · non publiée"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <LessonEditorDialog courseId={course.id} modules={modules ?? []} lesson={l} nextPosition={nextLessonPosition} />
                    <ConfirmActionButton
                      action={deleteLessonAction.bind(null, l.id)}
                      label="Supprimer"
                      destructive
                      confirmTitle="Supprimer cette leçon ?"
                      confirmText={`« ${l.title} » et la progression des membres sur cette leçon seront supprimées.`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune leçon. Ajoutez la première leçon de ce cours.</p>
          )}
        </SectionCard>

        <SectionCard title="Modules" description="Regroupent les leçons dans le sommaire.">
          <div className="space-y-4">
            {modules?.length ? (
              <ul className="divide-y">
                {modules.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 truncate">{m.title}</span>
                    <ConfirmActionButton
                      action={deleteModuleAction.bind(null, m.id)}
                      label="Supprimer"
                      destructive
                      confirmTitle="Supprimer ce module ?"
                      confirmText="Les leçons du module sont conservées et passent « sans module »."
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucun module.</p>
            )}
            <AddModuleForm courseId={course.id} />
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Quiz" description="La correction se fait en base : les bonnes réponses ne sont jamais envoyées aux membres." action={<QuizEditorDialog courseId={course.id} />}>
        {quizzes?.length ? (
          <div className="space-y-6">
            {quizzes.map((q) => {
              const questions = [...q.quiz_questions].sort((a, b) => a.position - b.position);
              const nextPosition = Math.max(0, ...questions.map((x) => x.position + 1));
              return (
                <div key={q.id} className="rounded-lg border p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-medium">{q.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {questions.length} question(s) · réussite à {q.pass_score} %{!q.is_published && " · non publié"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <QuestionEditorDialog quizId={q.id} nextPosition={nextPosition} />
                      <QuizEditorDialog courseId={course.id} quiz={q} />
                      <ConfirmActionButton
                        action={deleteQuizAction.bind(null, q.id)}
                        label="Supprimer"
                        destructive
                        confirmTitle="Supprimer ce quiz ?"
                        confirmText="Les questions et les résultats des membres pour ce quiz seront supprimés."
                      />
                    </div>
                  </div>
                  {questions.length > 0 && (
                    <ol className="mt-3 divide-y border-t">
                      {questions.map((x, i) => (
                        <li key={x.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                          <div className="min-w-0 flex-1 text-sm">
                            <p className="font-medium">
                              {i + 1}. {x.question}
                            </p>
                            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                              {x.options.map((o, k) => (
                                <li key={k} className={k === x.correct_index ? "font-medium text-positive" : undefined}>
                                  {k === x.correct_index ? "✓" : "·"} {o}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex gap-2">
                            <QuestionEditorDialog quizId={q.id} question={x} nextPosition={nextPosition} />
                            <ConfirmActionButton action={deleteQuestionAction.bind(null, x.id)} label="Supprimer" destructive confirmTitle="Supprimer cette question ?" />
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucun quiz pour ce cours.</p>
        )}
      </SectionCard>
    </div>
  );
}
