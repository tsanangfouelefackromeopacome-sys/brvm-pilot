import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Clock, FileText, GraduationCap } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonCompleteButton } from "@/components/academy/lesson-complete-button";
import { PremiumUpsell } from "@/components/academy/premium-upsell";
import { Disclaimer } from "@/components/common/disclaimer";
import { Markdown } from "@/components/common/markdown";
import { ContentActions } from "@/components/inspiration/content-actions";
import { buttonVariants } from "@/components/ui/button";
import { practiceFor } from "@/lib/academy/practice";
import { toEmbedUrl } from "@/lib/academy/video";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { getCompletedLessonIds, getCourseBySlug, getFavoriteLessonIds, getLessonContent } from "@/server/queries/academy";
import { getTrainingPortfolios } from "@/server/queries/training";

const SLUG = /^[a-z0-9-]{2,80}$/;
type Params = Promise<{ cours: string; lecon: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { cours, lecon } = await params;
  if (!SLUG.test(cours) || !SLUG.test(lecon)) return { title: "Leçon introuvable" };
  const data = await getCourseBySlug(cours);
  const lesson = data?.outline.find((l) => l.slug === lecon);
  return { title: lesson ? `${lesson.title} · ${data!.course.title}` : "Leçon introuvable" };
}

export default async function LessonPage({ params }: { params: Params }) {
  await requireUser();
  const { cours, lecon } = await params;
  if (!SLUG.test(cours) || !SLUG.test(lecon)) notFound();
  const data = await getCourseBySlug(cours);
  if (!data) notFound();
  const { course, modules, outline } = data;
  const index = outline.findIndex((l) => l.slug === lecon);
  if (index < 0) notFound();
  const item = outline[index];

  const practice = item.locked ? null : practiceFor(course.slug, lecon);
  const [lesson, completed, favorites, training] = await Promise.all([
    item.locked ? Promise.resolve(null) : getLessonContent(course.id, lecon),
    getCompletedLessonIds(),
    getFavoriteLessonIds(),
    practice ? getTrainingPortfolios() : Promise.resolve([]),
  ]);
  const prev = outline[index - 1];
  const next = outline[index + 1];
  const moduleTitle = modules.find((m) => m.id === item.moduleId)?.title;
  const embed = toEmbedUrl(lesson?.video_url);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link data-back-link href={`/academie/${course.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> {course.title}
      </Link>

      <header>
        <p className="text-xs font-medium tracking-[0.16em] text-gold-text uppercase">
          {moduleTitle ? `${moduleTitle} · ` : ""}Leçon {index + 1}/{outline.length}
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">{item.title}</h1>
        <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
          <Clock className="size-3.5" aria-hidden /> {item.durationMinutes} min de lecture
        </p>
      </header>

      {!lesson ? (
        <PremiumUpsell title="Cette leçon fait partie d'un cours Premium" />
      ) : (
        <>
          {embed && (
            <div className="aspect-video overflow-hidden rounded-xl border bg-black">
              <iframe
                src={embed}
                title={`Vidéo : ${lesson.title}`}
                className="size-full"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          )}
          {lesson.video_url && !embed && (
            <a href={lesson.video_url} target="_blank" rel="noopener noreferrer" className="text-sm text-gold-text underline underline-offset-4">
              Regarder la vidéo de la leçon (site externe)
            </a>
          )}

          <article className="rounded-xl border bg-card p-5 sm:p-7">
            <Markdown headingLevel={2} content={lesson.content || "Le contenu de cette leçon sera bientôt disponible."} />
            {lesson.pdf_url && (
              <a
                href={lesson.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors hover:border-gold/50"
              >
                <FileText className="size-5 text-gold-text" aria-hidden />
                <span className="font-medium">Télécharger le support PDF</span>
              </a>
            )}
          </article>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <LessonCompleteButton lessonId={lesson.id} completed={completed.has(lesson.id)} />
            <ContentActions entityType="lesson" entityId={lesson.id} text={`${lesson.title} — ${course.title} (Académie BRVM PILOT)`} isFavorite={favorites.has(lesson.id)} />
          </div>
        </>
      )}

      {lesson && practice && (
        <aside aria-labelledby="pratique-titre" className="flex flex-col gap-3 rounded-xl border border-dashed border-gold/50 bg-gold-soft/30 p-4 sm:flex-row sm:items-center">
          <GraduationCap className="size-6 shrink-0 text-gold-text" aria-hidden />
          <div className="flex-1 text-sm">
            <h2 id="pratique-titre" className="font-medium">
              Passer à la pratique, avec de l&apos;argent fictif
            </h2>
            <p className="mt-0.5 text-muted-foreground">{practice}</p>
          </div>
          <Link href={training[0] ? `/portefeuille?e=${training[0].id}` : "/portefeuille?entrainement=nouveau"} className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}>
            {training[0] ? "Mon entraînement" : "S'entraîner"}
          </Link>
        </aside>
      )}

      <nav aria-label="Navigation entre les leçons" className="grid gap-3 border-t pt-5 sm:grid-cols-2">
        {prev ? (
          <Link href={`/academie/${course.slug}/${prev.slug}`} className="rounded-lg border px-4 py-3 text-sm transition-colors hover:border-gold/50">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <ChevronLeft className="size-3.5" aria-hidden /> Précédente
            </span>
            <span className="mt-0.5 block font-medium">{prev.title}</span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {next ? (
          <Link href={`/academie/${course.slug}/${next.slug}`} className="rounded-lg border px-4 py-3 text-right text-sm transition-colors hover:border-gold/50">
            <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              Suivante <ChevronRight className="size-3.5" aria-hidden />
            </span>
            <span className="mt-0.5 block font-medium">{next.title}</span>
          </Link>
        ) : (
          <Link href={`/academie/${course.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-auto py-3")}>
            Fin du cours · retour au sommaire
          </Link>
        )}
      </nav>

      <Disclaimer />
    </div>
  );
}
