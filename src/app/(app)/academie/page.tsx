import type { Metadata } from "next";
import { Crown, GraduationCap } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { BadgeGrid } from "@/components/academy/badge-grid";
import { CourseCard } from "@/components/academy/course-card";
import { PremiumUpsell } from "@/components/academy/premium-upsell";
import { ProgressBar } from "@/components/academy/progress-bar";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { ACADEMY_LEVELS } from "@/lib/content/constants";
import { cn } from "@/lib/utils";
import { getAcademyStats, getCourseCatalog } from "@/server/queries/academy";

export const metadata: Metadata = { title: "Académie" };

export default async function AcademiePage({ searchParams }: { searchParams: Promise<{ niveau?: string }> }) {
  await requireUser();
  const { niveau } = await searchParams;
  const [catalog, stats] = await Promise.all([getCourseCatalog(), getAcademyStats()]);
  const level = ACADEMY_LEVELS.find((l) => l.code === niveau)?.code ?? null;
  // Trois niveaux : Débutant (gratuit), Intermédiaire et Expert (Premium, contrôlé en base)
  const groups = ACADEMY_LEVELS.map((l) => ({ ...l, courses: catalog.filter((c) => c.level === l.code) })).filter(
    (g) => g.courses.length && (!level || g.code === level),
  );
  const premiumLocked = catalog.some((c) => c.locked);
  const firstPremium = groups.find((g) => g.premium)?.code;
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
        description={`${catalog.length} parcours en trois niveaux : Débutant, gratuit pour tous, puis Intermédiaire et Expert, réservés aux membres Premium. Exemples chiffrés et quiz pour comprendre la BRVM, lire une société et construire votre patrimoine pas à pas.`}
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

      <nav aria-label="Niveaux de l'Académie" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/academie" className={chip(!level)} aria-current={!level ? "page" : undefined}>
          Tous les niveaux
        </Link>
        {ACADEMY_LEVELS.map((l) => (
          <Link key={l.code} href={`/academie?niveau=${l.code}`} className={chip(level === l.code)} aria-current={level === l.code ? "page" : undefined}>
            {l.label}
            <span className="ml-1.5 font-normal text-muted-foreground">· {l.premium ? "Premium" : "gratuit"}</span>
          </Link>
        ))}
      </nav>

      {groups.length ? (
        groups.map((g) => (
          <Fragment key={g.code}>
            {g.premium && premiumLocked && g.code === firstPremium && <PremiumUpsell title="Débloquez les parcours Intermédiaire et Expert" />}
            <section aria-labelledby={`niveau-${g.code}`} className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={`niveau-${g.code}`} className="text-lg font-semibold tracking-tight">
                    {g.label}
                  </h2>
                  {g.premium ? (
                    <Badge variant="outline" className="border-gold/40 bg-gold-soft text-gold-text">
                      <Crown className="size-3" aria-hidden /> Premium
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-positive/40 text-positive">
                      Gratuit
                    </Badge>
                  )}
                  <span className="text-sm text-muted-foreground">
                    {g.courses.length} parcours
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{g.description}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {g.courses.map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
            </section>
          </Fragment>
        ))
      ) : (
        <EmptyState icon={GraduationCap} title="Aucun cours à ce niveau pour le moment" description="De nouveaux cours sont ajoutés régulièrement." />
      )}

      <Disclaimer />
    </div>
  );
}
