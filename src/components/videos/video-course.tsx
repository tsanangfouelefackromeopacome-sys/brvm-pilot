"use client";

import { ChevronLeft, ChevronRight, ExternalLink, Play } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { playlistUrl } from "@/lib/videos/youtube";
import { VideoPlayerDialog, VideoThumbButton, type VideoCardData } from "./video-card";

export interface VideoCourseData {
  id: string;
  playlist_id: string;
  title: string;
  channel_title: string;
  description: string | null;
  videos: (VideoCardData & { id: string })[];
}

/**
 * Parcours (playlist choisie par l'administration) : les vidéos dans l'ordre de leur auteur,
 * numérotées comme des leçons. La fenêtre de lecture permet de passer à la vidéo suivante
 * sans revenir à la liste.
 */
export function VideoCourse({ course }: { course: VideoCourseData }) {
  const [index, setIndex] = useState<number | null>(null);
  const n = course.videos.length;
  const current = index === null ? null : course.videos[index];
  const headingId = `parcours-${course.id}`;

  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3 rounded-xl border bg-card/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h3 id={headingId} className="font-medium text-balance">
            {course.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            {course.channel_title} · {n} vidéo{n > 1 ? "s" : ""} à suivre dans l&apos;ordre
          </p>
          {course.description && <p className="mt-1.5 text-sm text-muted-foreground">{course.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={() => setIndex(0)}>
            <Play aria-hidden className="fill-current" /> Commencer le parcours
          </Button>
          <a
            href={playlistUrl(course.playlist_id)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1 text-xs font-medium text-gold-text hover:underline"
          >
            Playlist sur YouTube <ExternalLink className="size-3" aria-hidden />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        </div>
      </div>

      <ol className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 sm:-mx-4 sm:px-4" aria-label={`Vidéos du parcours ${course.title}`}>
        {course.videos.map((v, i) => (
          <li key={v.id} className="w-60 shrink-0 snap-start sm:w-64">
            <VideoThumbButton video={v} episode={i + 1} onOpen={() => setIndex(i)} />
          </li>
        ))}
      </ol>

      <Dialog open={index !== null} onOpenChange={(open) => !open && setIndex(null)}>
        {current && index !== null && (
          <VideoPlayerDialog video={current} open context={`${course.title} · vidéo ${index + 1} sur ${n} · ${course.channel_title}`}>
            <div className="flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" disabled={index === 0} onClick={() => setIndex(index - 1)}>
                <ChevronLeft aria-hidden /> Précédente
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                {index + 1} / {n}
              </span>
              <Button size="sm" disabled={index === n - 1} onClick={() => setIndex(index + 1)}>
                Suivante <ChevronRight aria-hidden />
              </Button>
            </div>
          </VideoPlayerDialog>
        )}
      </Dialog>
    </section>
  );
}
