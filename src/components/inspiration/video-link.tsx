import { PlayCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { videoPlatformLabel, type VideoLinkData } from "@/lib/content/videos";

/**
 * Bouton « Voir la vidéo » : ouvre la vidéo associée sur la plateforme (nouvel
 * onglet), via /videos/[id] qui compte le clic.
 */
export function VideoLink({ video, className, compact }: { video: VideoLinkData | null | undefined; className?: string; compact?: boolean }) {
  if (!video) return null;
  return (
    <a
      href={`/videos/${video.id}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group flex max-w-full items-center gap-3 rounded-xl border border-gold/30 bg-gold-soft/60 px-3 py-2.5 text-left transition-colors hover:border-gold/60",
        compact && "py-2",
        className,
      )}
    >
      <PlayCircle className="size-5 shrink-0 text-gold-text" aria-hidden />
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-gold-text">Voir la vidéo sur {videoPlatformLabel(video.platform)}</span>
        <span className="block truncate text-xs text-muted-foreground">{video.title}</span>
      </span>
    </a>
  );
}
