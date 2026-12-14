"use client";

import { ExternalLink, Play } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import { embedUrl, formatDuration, thumbnailUrl, VIDEO_THEMES, watchUrl, type VideoTheme } from "@/lib/videos/youtube";

export interface VideoCardData {
  youtube_id: string;
  title: string;
  description: string;
  channel_title: string;
  published_at: string;
  is_founder: boolean;
  theme: string;
  embeddable: boolean;
  duration_seconds: number | null;
}

const themeLabel = (t: string) => VIDEO_THEMES[t as VideoTheme]?.label ?? VIDEO_THEMES.autres.label;

/** Vignette d'une vidéo : un clic ouvre le lecteur YouTube dans l'application. */
export function VideoCard({ video }: { video: VideoCardData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <VideoThumbButton video={video} onOpen={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen}>
        <VideoPlayerDialog video={video} open={open} />
      </Dialog>
    </>
  );
}

/** Vignette cliquable (miniature YouTube, durée, titre, chaîne, date, thème). */
export function VideoThumbButton({ video, onOpen, episode }: { video: VideoCardData; onOpen: () => void; episode?: number }) {
  const duration = formatDuration(video.duration_seconds);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="group flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left transition-colors outline-none hover:border-gold/50 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="relative block aspect-video w-full overflow-hidden bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- miniature servie par YouTube (i.ytimg.com), déjà au bon format */}
        <img
          src={thumbnailUrl(video.youtube_id)}
          alt=""
          loading="lazy"
          decoding="async"
          width={320}
          height={180}
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/10 transition-colors group-hover:bg-black/25" aria-hidden>
          <span className="flex size-11 items-center justify-center rounded-full bg-black/60 text-white">
            <Play className="ml-0.5 size-5 fill-current" />
          </span>
        </span>
        {episode !== undefined && (
          <span className="absolute top-1.5 left-1.5 rounded bg-gold px-1.5 py-0.5 text-[11px] font-semibold text-black tabular-nums">
            <span className="sr-only">Vidéo </span>
            {episode}
          </span>
        )}
        {duration && (
          <span className="absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">{duration}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-3">
        <span className="line-clamp-2 text-sm font-medium text-balance">{video.title}</span>
        <span className="text-xs text-muted-foreground">
          {video.channel_title} · <time dateTime={video.published_at}>{formatDate(video.published_at)}</time>
        </span>
        <span className="mt-auto pt-1">
          <Badge variant="outline" className="font-normal">
            {themeLabel(video.theme)}
          </Badge>
        </span>
      </span>
    </button>
  );
}

/**
 * Contenu de la fenêtre de lecture (à placer dans un Dialog). `context` remplace la ligne
 * chaîne · date · thème (ex. « Parcours … · vidéo 2 sur 9 ») ; `children` s'ajoute en bas.
 */
export function VideoPlayerDialog({
  video,
  open,
  context,
  children,
}: {
  video: VideoCardData;
  open: boolean;
  context?: string;
  children?: React.ReactNode;
}) {
  return (
    <DialogContent className="max-h-[92dvh] gap-3 overflow-y-auto p-3 sm:max-w-3xl sm:p-4">
      <DialogHeader className="pr-8">
        <DialogTitle className="text-base leading-snug">{video.title}</DialogTitle>
        <DialogDescription>
          {context ?? `${video.channel_title} · ${formatDate(video.published_at)} · ${themeLabel(video.theme)}`}
        </DialogDescription>
      </DialogHeader>
      {open &&
        (video.embeddable ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
            <iframe
              key={video.youtube_id}
              src={embedUrl(video.youtube_id)}
              title={`Lecteur vidéo : ${video.title}`}
              className="absolute inset-0 size-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              loading="lazy"
            />
          </div>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            L&apos;auteur de cette vidéo ne permet pas de la lire en dehors de YouTube. Elle s&apos;ouvre sur YouTube.
          </p>
        ))}
      {children}
      {video.description && <p className="line-clamp-6 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">{video.description}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a
          href={watchUrl(video.youtube_id)}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1 text-sm font-medium text-gold-text hover:underline"
        >
          Voir sur YouTube <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
        <p className="text-[11px] text-muted-foreground">Les propos tenus n&apos;engagent que leurs auteurs.</p>
      </div>
    </DialogContent>
  );
}
