import { GraduationCap } from "lucide-react";
import { ACADEMY_CATEGORIES } from "@/lib/content/constants";
import { SectionHeading } from "./section-heading";

export function AcademyTeaser() {
  return (
    <section id="academie" className="scroll-mt-20 border-t bg-surface py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Académie BRVM PILOT"
          title="Treize parcours pour passer de débutant à investisseur averti"
          description="Près de 100 leçons détaillées, exemples chiffrés, quiz, suivi de progression et badges : apprenez à votre rythme."
        />
        <ol className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACADEMY_CATEGORIES.map((c, i) => (
            <li key={c.code} className="flex items-center gap-4 rounded-xl border bg-card p-4">
              <span className="tabular flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-sm font-semibold text-gold-text">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="font-medium">{c.label}</span>
              <GraduationCap className="ml-auto size-4 text-muted-foreground" aria-hidden />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
