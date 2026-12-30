"use client";

import { Download, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { trackEventAction } from "@/server/actions/events";

const btn =
  "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

/** Le navigateur sait-il partager une image (WhatsApp, statuts…) ? Téléphones surtout. */
function canShareImages() {
  try {
    return typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "test.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}
const noop = () => () => {};

/**
 * Télécharger l'image de la citation, ou la partager directement (statut
 * WhatsApp, groupes…) quand le téléphone le permet. Le bouton de partage
 * n'apparaît que si le navigateur sait partager une image.
 */
export function QuoteCardActions({
  quoteId,
  entityType = "quote",
  imagePath,
  downloadPath,
  fileName,
  shareText,
  className,
}: {
  /** Identifiant du contenu partagé (citation ou bilan du marché) */
  quoteId: string;
  entityType?: "quote" | "market_report";
  imagePath: string;
  downloadPath: string;
  fileName: string;
  /** Légende jointe à l'image partagée (WhatsApp la reprend sous l'image) */
  shareText?: string;
  className?: string;
}) {
  const shareable = useSyncExternalStore(noop, canShareImages, () => false);
  const [sharing, setSharing] = useState(false);
  const track = () => void trackEventAction({ eventType: "partage", entityType, entityId: quoteId });

  const share = async () => {
    setSharing(true);
    try {
      const res = await fetch(imagePath);
      if (!res.ok) throw new Error("image");
      const file = new File([await res.blob()], fileName, { type: "image/png" });
      try {
        await navigator.share(shareText ? { files: [file], text: shareText } : { files: [file] });
      } catch (error) {
        // Certaines applications refusent une image accompagnée d'un texte : l'image seule
        if (!shareText || (error instanceof DOMException && error.name === "AbortError")) throw error;
        await navigator.share({ files: [file] });
      }
      track();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Partage impossible : téléchargez l'image puis partagez-la depuis votre galerie.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <a href={downloadPath} download={fileName} className={cn(btn, "border-gold/40 bg-gold-soft/60 text-gold-text hover:bg-gold-soft")} onClick={track}>
        <Download className="size-4" aria-hidden /> Télécharger l&apos;image
      </a>
      {shareable && (
        <button type="button" className={btn} onClick={share} disabled={sharing}>
          <Share2 className="size-4" aria-hidden /> {sharing ? "Préparation…" : "Partager l'image"}
        </button>
      )}
    </div>
  );
}
