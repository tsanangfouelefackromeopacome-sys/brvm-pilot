import type { Metadata } from "next";
import { CheckCircle2, ChevronLeft, Circle, Clock, ListChecks, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PremiumUpsell } from "@/components/academy/premium-upsell";
import { ProgressBar } from "@/components/academy/progress-bar";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { COURSE_CATEGORY_LABEL, COURSE_LEVEL_LABEL, getCompletedLessonIds, getCourseBySlug, getQuizAttempts } from "@/server/queries/academy";

const SLUG = /^[a-z0-9-]{2,80}$/;

export async function generateMetadata({ params }: { params: Promise<{ cours: string }> }): Promise<Metadata> {
  const { cours } = await params;
  if (!SLUG.test(cours)) return { title: "Cours introuvable" };
  const data = await getCourseBySlug(cours);
  return { title: data ? `${data.course.title} · Académie` : "Cours introuvable" };
}

export default async function CoursePage({ params }: { params: Promise<{ cours: string }> }) {
  await requireUser();
  const { cours } = await params;
  if (!SLUG.test(cours)) notFound();
  const data = await getCourseBySlug(cours);
  if (!data) notFound();
  const { course, modules, outline, quizzes } = data;
  const [completed, attempts] = await Promise.all([getCompletedLessonIds(), getQuizAttempts()]);

  const locked = outline.some((l) => l.locked);
  const doneCount = outline.filter((l) => completed.has(l.id)).length;
  const pct = outline.length ? Math.round((doneCount / outline.length) * 100) : 0;
  const duration = outline.reduce((s, l) => s + l.durationMinutes, 0);
  const next = outline.find((l) => !completed.has(l.id)) ?? outline[0];

  // Regroupement par module (les leçons sans module vont dans « Leçons »)
  const groups = [
    ...modules.map((m) => ({ id: m.id, title: m.title, lessons: outline.filter((l) => l.moduleId === m.id) })),
    { id: "sans-module", title: "Leçons", lessons: outline.filter((l) => !l.moduleId || !modules.some((m) => m.id === l.moduleId)) },
  ].filter((g) => g.lessons.length > 0);

  return (
    <div className="space-y-6">
      <Link data-back-link href="/academie" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Académie
      </Link>

      <PageHeader
        eyebrow={COURSE_CATEGORY_LABEL[course.category] ?? "Cours"}
        title={course.title}
        description={course.summary}
        actions={
          !locked && next ? (
            <Link href={`/academie/${course.slug}/${next.slug}`} className={buttonVariants()}>
              {doneCount === 0 ? "Commencer le cours" : doneCount === outline.length ? "Revoir le cours" : "Continuer"}
            </Link>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{COURSE_LEVEL_LABEL[course.level] ?? course.level}</Badge>
        {course.is_premium && (
          <Badge variant="outline" className="border-gold/40 bg-gold-soft text-gold-text">
            Premium
          </Badge>
        )}
        <span>
          {outline.length} leçon{outline.length > 1 ? "s" : ""}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden /> {duration} min
        </span>
      </div>

      {locked && <PremiumUpsell title="Débloquez ce cours avec Premium" />}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {groups.map((g) => (
            <SectionCard key={g.id} title={g.title} contentClassName="p-0 sm:p-0">
              <ol className="divide-y">
                {g.lessons.map((l) => {
                  const done = completed.has(l.id);
                  const content = (
                    <>
                      {l.locked ? (
                        <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Verrouillée" />
                      ) : done ? (
                        <CheckCircle2 className="size-4 shrink-0 text-positive" aria-label="Terminée" />
                      ) : (
                        <Circle className="size-4 shrink-0 text-muted-foreground" aria-label="À faire" />
                      )}
                      <span className="min-w-0 flex-1 font-medium">{l.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{l.durationMinutes} min</span>
                    </>
                  );
                  return (
                    <li key={l.id}>
                      {l.locked ? (
                        <div className="flex items-center gap-3 px-4 py-3 text-sm text-muted-foreground sm:px-5">{content}</div>
                      ) : (
                        <Link
                          href={`/academie/${course.slug}/${l.slug}`}
                          className="flex items-center gap-3 px-4 py-3 text-sm transition-colors outline-none hover:bg-muted focus-visible:bg-muted sm:px-5"
                        >
                          {content}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </SectionCard>
          ))}
          {!outline.length && <p className="text-sm text-muted-foreground">Les leçons de ce cours seront bientôt disponibles.</p>}
        </div>

        <div className="space-y-4">
          <SectionCard title="Progression">
            <p className="text-2xl font-semibold tabular-nums">{pct} %</p>
            <ProgressBar className="mt-2" value={pct} label={`Progression du cours ${course.title}`} />
            <p className="mt-2 text-xs text-muted-foreground">
              {doneCount} leçon{doneCount > 1 ? "s" : ""} terminée{doneCount > 1 ? "s" : ""} sur {outline.length}
            </p>
          </SectionCard>

          {quizzes.map((q) => {
            const mine = attempts.filter((a) => a.quiz_id === q.id);
            const best = mine.reduce<(typeof mine)[number] | null>((b, a) => (!b || a.score / a.total > b.score / b.total ? a : b), null);
            return (
              <SectionCard key={q.id} title={q.title} description={q.description || undefined}>
                <div className="flex items-center gap-2 text-sm">
                  <ListChecks className="size-4 text-gold-text" aria-hidden />
                  <span>Seuil de réussite : {q.pass_score} %</span>
                </div>
                {best ? (
                  <p className={cn("mt-2 text-sm", best.passed ? "text-positive" : "text-muted-foreground")}>
                    Meilleur score : {best.score}/{best.total} {best.passed ? "· réussi" : ""}
                    <span className="block text-xs text-muted-foreground">
                      {mine.length} tentative{mine.length > 1 ? "s" : ""} · dernière le {formatDate(mine[0].created_at)}
                    </span>
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Pas encore de tentative.</p>
                )}
                {locked ? (
                  <p className="mt-3 text-xs text-muted-foreground">Disponible avec l'accès Premium.</p>
                ) : (
                  <Link href={`/academie/${course.slug}/quiz/${q.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}>
                    {best ? "Refaire le quiz" : "Passer le quiz"}
                  </Link>
                )}
              </SectionCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
