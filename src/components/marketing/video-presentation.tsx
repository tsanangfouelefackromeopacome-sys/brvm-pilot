import Link from "next/link";
import { PresentationPlayer } from "@/components/presentation/presentation-player";
import { PRESENTATION_CHAPTERS } from "@/lib/presentation-video";
import { SectionHeading } from "./section-heading";

/** Section « Présentation en vidéo » de la page d'accueil. */
export function VideoPresentation() {
  return (
    <section id="video" className="scroll-mt-20 border-t py-20 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Présentation en vidéo"
          title="Découvrez BRVM PILOT en 4 minutes"
          description="Chaque rubrique expliquée avec les vraies captures de l'application : à quoi elle sert, comment elle fonctionne et ce qu'elle vous apporte."
        />
        <PresentationPlayer className="mt-10" chapters={PRESENTATION_CHAPTERS.filter((c) => c.main)} />
        <p className="mt-5 text-center text-sm text-muted-foreground">
          Vidéo sans voix off · portefeuille fictif de démonstration ·{" "}
          <Link href="/presentation" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
            Voir le sommaire détaillé
          </Link>
        </p>
      </div>
    </section>
  );
}
