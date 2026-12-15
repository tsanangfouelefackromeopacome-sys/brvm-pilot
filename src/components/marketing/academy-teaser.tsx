import { Crown, GraduationCap } from "lucide-react";
import { ACADEMY_CATEGORIES, ACADEMY_LEVELS } from "@/lib/content/constants";
import { SectionHeading } from "./section-heading";

export function AcademyTeaser() {
  return (
    <section id="academie" className="scroll-mt-20 border-t bg-surface py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Académie BRVM PILOT"
          title="Treize parcours pour passer de débutant à investisseur averti"
          description="Près de 100 leçons détaillées, exemples chiffrés, quiz, suivi de progression et badges. Le niveau Débutant est gratuit ; les niveaux Intermédiaire et Expert sont inclus dans Premium."
        />
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {ACADEMY_LEVELS.map((level) => (
            <div key={level.code}>
              <h3 className="flex items-center gap-2 font-semibold">
                {level.label}
                <span
                  className={
                    level.premium
                      ? "inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-text"
                      : "rounded-full border border-positive/40 px-2 py-0.5 text-xs font-medium text-positive"
                  }
                >
                  {level.premium && <Crown className="size-3" aria-hidden />}
                  {level.premium ? "Premium" : "Gratuit"}
                </span>
              </h3>
              <ol className="mt-3 grid gap-3">
                {ACADEMY_CATEGORIES.map((c, i) =>
                  c.level === level.code ? (
                    <li key={c.code} className="flex items-center gap-4 rounded-xl border bg-card p-4">
                      <span className="tabular flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-sm font-semibold text-gold-text">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="font-medium">{c.label}</span>
                      <GraduationCap className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </li>
                  ) : null,
                )}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
