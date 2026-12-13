import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { BadgeGrid } from "@/components/academy/badge-grid";
import { CourseCard } from "@/components/academy/course-card";
import { ProgressBar } from "@/components/academy/progress-bar";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { COURSE_CATEGORY_LABEL, getAcademyStats, getCourseCatalog } from "@/server/queries/academy";

export const metadata: Metadata = { title: "Académie" };

export default async function AcademiePage({ searchParams }: { searchParams: Promise<{ categorie?: string }> }) {
  await requireUser();
  const { categorie } = await searchParams;
  const [catalog, stats] = await Promise.all([getCourseCatalog(), getAcademyStats()]);
  const category = categorie && COURSE_CATEGORY_LABEL[categorie] ? categorie : null;
  const courses = category ? catalog.filter((c) => c.category === category) : catalog;
  const categories = [...new Set(catalog.map((c) => c.category))];
  const resume = catalog.find((c) => !c.locked && c.completedCount > 0 && c.completedCount < c.lessonCount) ?? catalog.find((c) => !c.locked && c.completedCount === 0);

  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Apprendre"
        title="Académie BRVM PILOT"
        description="Treize parcours détaillés, avec exemples chiffrés et quiz, pour comprendre la BRVM, lire une société et construire votre patrimoine pas à pas."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Votre progression" className="lg:col-span-1">
          <p className="text-3xl font-semibold tabular-nums">{stats.overallPct} %</p>
          <ProgressBar className="mt-3" value={stats.overallPct} label="Progression globale dans l'Académie" />
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-muted px-2 py-2.5">
              <dt className="text-[11px] text-muted-foreground">Leçons</dt>
              <dd className="text-sm font-semibold tabular-nums">
                {stats.lessonsCompleted}/{stats.totalLessons}
              </dd>
            </div>
            <div className="rounded-lg bg-muted px-2 py-2.5">
              <dt className="text-[11px] text-muted-foreground">Cours finis</dt>
              <dd className="text-sm font-semibold tabular-nums">
                {stats.coursesCompleted}/{stats.totalCourses}
              </dd>
            </div>
            <div className="rounded-lg bg-muted px-2 py-2.5">
              <dt className="text-[11px] text-muted-foreground">Quiz réussis</dt>
              <dd className="text-sm font-semibold tabular-nums">{stats.quizzesPassed}</dd>
            </div>
          </dl>
          {resume && (
            <Link href={`/academie/${resume.slug}`} className="mt-4 block rounded-lg border px-3 py-2.5 text-sm transition-colors hover:border-gold/50">
              <span className="block text-xs text-muted-foreground">{resume.completedCount > 0 ? "Reprendre" : "Commencer"}</span>
              <span className="font-medium">{resume.title}</span>
            </Link>
          )}
        </SectionCard>
        <SectionCard title="Badges" description="Obtenus automatiquement selon votre progression réelle." className="lg:col-span-2">
          <BadgeGrid badges={stats.badges.slice(0, 4)} />
          {stats.badges.length > 4 && (
            <details className="group mt-3">
              <summary className="cursor-pointer text-xs font-medium text-gold-text">Voir tous les badges ({stats.badges.length})</summary>
              <div className="mt-3"><BadgeGrid badges={stats.badges.slice(4)} /></div>
            </details>
          )}
        </SectionCard>
      </div>

      <nav aria-label="Filtrer par thème" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/academie" className={chip(!category)} aria-current={!category ? "page" : undefined}>
          Tous les cours
        </Link>
        {categories.map((c) => (
          <Link key={c} href={`/academie?categorie=${c}`} className={chip(category === c)} aria-current={category === c ? "page" : undefined}>
            {COURSE_CATEGORY_LABEL[c] ?? c}
          </Link>
        ))}
      </nav>

      {courses.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      ) : (
        <EmptyState icon={GraduationCap} title="Aucun cours dans ce thème pour le moment" description="De nouveaux cours sont ajoutés régulièrement." />
      )}

      <Disclaimer />
    </div>
  );
}
