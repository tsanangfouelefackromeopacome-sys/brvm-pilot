"use client";

import { useRef, useState } from "react";
import { chapterAt, formatTimestamp, PRESENTATION_VIDEO, type PresentationChapter } from "@/lib/presentation-video";
import { cn } from "@/lib/utils";

/**
 * Lecteur de la vidéo de présentation, avec un sommaire cliquable (chaque entrée lance la vidéo
 * à ce moment-là). Rien n'est téléchargé avant le clic sur Lecture (preload="none") : l'image
 * d'aperçu suffit, ce qui ménage les forfaits mobiles. Les téléphones reçoivent la version 720p.
 */
export function PresentationPlayer({
  chapters = [],
  variant = "chips",
  className,
}: {
  chapters?: PresentationChapter[];
  /** « chips » : pastilles sous la vidéo ; « list » : sommaire détaillé en liste. */
  variant?: "chips" | "list";
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(-1);

  function playFrom(start: number) {
    const video = videoRef.current;
    if (!video) return;
    // play() est appelé pendant le clic : les navigateurs (iPhone compris) l'autorisent alors avec le son.
    void video.play().catch(() => {});
    if (video.readyState >= 1) video.currentTime = start;
    else video.addEventListener("loadedmetadata", () => (video.currentTime = start), { once: true });
    const box = video.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight) video.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className={className}>
      <div className="overflow-hidden rounded-2xl border bg-black shadow-2xl shadow-gold/5">
        <video
          ref={videoRef}
          controls
          preload="none"
          playsInline
          poster={PRESENTATION_VIDEO.poster}
          width={1920}
          height={1080}
          className="aspect-video h-auto w-full"
          aria-label={`${PRESENTATION_VIDEO.title} (environ 4 minutes, sans voix off)`}
          onTimeUpdate={(e) => setCurrent(chapterAt(chapters, e.currentTarget.currentTime))}
        >
          <source src={PRESENTATION_VIDEO.sd} type="video/mp4" media="(max-width: 767px)" />
          <source src={PRESENTATION_VIDEO.hd} type="video/mp4" />
          Votre navigateur ne peut pas lire cette vidéo : <a href={PRESENTATION_VIDEO.hd}>téléchargez-la (MP4)</a>.
        </video>
      </div>

      {chapters.length > 0 && variant === "chips" && (
        <nav aria-label="Parties de la vidéo" className="mt-4">
          <ol className="flex flex-wrap justify-center gap-2">
            {chapters.map((c, i) => (
              <li key={c.start}>
                <button
                  type="button"
                  onClick={() => playFrom(c.start)}
                  aria-current={i === current ? "true" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm transition-colors hover:border-gold/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    i === current ? "border-gold/60 bg-gold-soft text-gold-text" : "text-muted-foreground",
                  )}
                >
                  <span className="tabular text-xs font-medium text-gold-text">{formatTimestamp(c.start)}</span>
                  {c.label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {chapters.length > 0 && variant === "list" && (
        <nav aria-label="Sommaire de la vidéo" className="mt-8">
          <h2 className="text-lg font-semibold">Au sommaire</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cliquez sur une rubrique pour la regarder directement.</p>
          <ol className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {chapters.map((c, i) => (
              <li key={c.start} className={cn(c.main && i > 0 && "sm:col-span-2 sm:mt-3")}>
                <button
                  type="button"
                  onClick={() => playFrom(c.start)}
                  aria-current={i === current ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    i === current && "bg-gold-soft",
                    c.main ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span className="tabular w-10 shrink-0 text-xs font-medium text-gold-text">{formatTimestamp(c.start)}</span>
                  <span className={cn(i === current && "text-foreground")}>{c.label}</span>
                  {c.isNew && (
                    <span className="ml-auto rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold-text">
                      Nouveau
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  );
}
