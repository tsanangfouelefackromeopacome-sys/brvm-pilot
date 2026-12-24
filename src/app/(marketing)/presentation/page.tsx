import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileDown, Film } from "lucide-react";
import { Disclaimer } from "@/components/common/disclaimer";
import { PresentationPlayer } from "@/components/presentation/presentation-player";
import { JsonLd } from "@/components/seo/json-ld";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUserId } from "@/lib/auth/session";
import { USER_GUIDE_PDF } from "@/lib/guide";
import { PRESENTATION_CHAPTERS, PRESENTATION_VIDEO } from "@/lib/presentation-video";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Présentation en vidéo",
  description: PRESENTATION_VIDEO.description,
  alternates: { canonical: "/presentation" },
  openGraph: {
    type: "video.other",
    title: PRESENTATION_VIDEO.title,
    description: PRESENTATION_VIDEO.description,
    images: [{ url: PRESENTATION_VIDEO.poster, width: 1280, height: 720 }],
    videos: [{ url: PRESENTATION_VIDEO.hd, type: "video/mp4", width: 1920, height: 1080 }],
  },
};

/** Données structurées de la vidéo (schema.org VideoObject) pour les moteurs de recherche. */
function videoData() {
  const url = siteUrl().replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: PRESENTATION_VIDEO.title,
    description: PRESENTATION_VIDEO.description,
    thumbnailUrl: `${url}${PRESENTATION_VIDEO.poster}`,
    contentUrl: `${url}${PRESENTATION_VIDEO.hd}`,
    uploadDate: PRESENTATION_VIDEO.publishedAt,
    duration: PRESENTATION_VIDEO.isoDuration,
    inLanguage: "fr",
    publisher: { "@id": `${url}/#organisation` },
  };
}

export default async function PresentationPage() {
  const signedIn = Boolean(await getSessionUserId());

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <JsonLd data={videoData()} />
      <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Présentation en vidéo</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">BRVM PILOT en 4 minutes</h1>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        Chaque rubrique de l&apos;application, montrée avec ses vraies captures : à quoi elle sert, comment elle fonctionne
        et ce qu&apos;elle vous apporte. La vidéo n&apos;a pas de voix off : tout est écrit à l&apos;écran.
      </p>

      <PresentationPlayer className="mt-8" chapters={PRESENTATION_CHAPTERS} variant="list" />

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-6">
          <FileDown className="size-5 text-gold-text" aria-hidden />
          <h2 className="mt-3 font-semibold">Vous préférez lire ?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Le guide d&apos;utilisation reprend chaque rubrique en détail, étape par étape.
          </p>
          <a href={USER_GUIDE_PDF} download className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
            Télécharger le guide (PDF)
          </a>
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <Film className="size-5 text-gold-text" aria-hidden />
          <h2 className="mt-3 font-semibold">Partager la vidéo</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Téléchargez le fichier pour l&apos;envoyer sur WhatsApp ou le montrer sans connexion (MP4, 28 Mo).
          </p>
          <a
            href={PRESENTATION_VIDEO.hd}
            download="BRVM-PILOT-presentation.mp4"
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-gold-text underline underline-offset-2 hover:decoration-2"
          >
            Télécharger la vidéo (MP4)
          </a>
        </div>
      </div>

      <div className="mt-10 rounded-2xl border bg-card p-6 text-center sm:p-8">
        <h2 className="text-xl font-semibold">{signedIn ? "Retrouvez tout cela dans votre espace" : "Prêt à essayer ?"}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {signedIn ? "Toutes les rubriques de la vidéo sont accessibles depuis votre tableau de bord." : "Créez votre compte gratuit et commencez dès aujourd'hui."}
        </p>
        <Link href={signedIn ? "/tableau-de-bord" : "/inscription"} className={buttonVariants({ size: "lg", className: "mt-5 h-11 px-6" })}>
          {signedIn ? "Ouvrir mon tableau de bord" : "Créer mon compte gratuit"} <ArrowRight />
        </Link>
      </div>

      <p className="mt-8 text-xs text-muted-foreground">
        Captures réelles de l&apos;application ; le portefeuille montré est un exemple fictif de démonstration. {PRESENTATION_VIDEO.musicCredit}
      </p>
      <Disclaimer className="mt-4" />
    </div>
  );
}
