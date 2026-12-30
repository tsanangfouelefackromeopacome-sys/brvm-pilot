"use client";

import { Check, Copy, Heart, Share2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { trackEventAction } from "@/server/actions/events";
import { toggleFavoriteAction } from "@/server/actions/favorites";

type EntityType = "inspiration_post" | "quote" | "glossary_term" | "lesson" | "news_article" | "market_report";

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.17-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.07.89.9-2.99-.2-.31a8.2 8.2 0 1 1 6.85 3.74Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.17-.29.18-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.31c-.22.25-.86.84-.86 2.04 0 1.2.88 2.37 1 2.53.12.17 1.73 2.64 4.2 3.7.59.25 1.04.4 1.4.52.59.19 1.12.16 1.55.1.47-.07 1.46-.6 1.66-1.17.21-.58.21-1.07.15-1.17-.06-.1-.22-.17-.47-.29Z" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8h3.3Z" />
    </svg>
  );
}

const btn = "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors hover:bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Actions sur un contenu : favori, copie, partage WhatsApp / Facebook.
 * Le partage pointe vers une page publique de BRVM PILOT (shareUrl) — jamais vers un contenu tiers.
 */
export function ContentActions({
  entityType,
  entityId,
  text,
  shareUrl,
  message,
  isFavorite,
  showFavorite = true,
  className,
}: {
  entityType: EntityType;
  entityId: string;
  text: string;
  shareUrl?: string;
  /** Message complet, lien déjà inclus (légende d'un bilan) : copié et partagé tel quel */
  message?: string;
  isFavorite?: boolean;
  /** Bouton « favori » (absent pour les contenus qui ne se mettent pas en favori) */
  showFavorite?: boolean;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [fav, setFav] = useOptimistic(Boolean(isFavorite));
  const [copied, setCopied] = useState(false);
  const fullText = message ?? (shareUrl ? `${text}\n\n${shareUrl}` : text);

  const toggleFav = () =>
    startTransition(async () => {
      setFav(!fav);
      // Les bilans du marché ne se mettent pas en favori (bouton masqué)
      const res = await toggleFavoriteAction({ entityType: entityType as Exclude<EntityType, "market_report">, entityId });
      if (!res.ok) toast.error(res.error);
      else toast.success(res.data?.favorite ? "Ajouté à vos favoris" : "Retiré de vos favoris");
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("Texte copié");
    } catch {
      toast.error("Copie impossible sur ce navigateur.");
    }
  };

  const track = () => void trackEventAction({ eventType: "partage", entityType, entityId });

  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share(message ? { text: message } : { text, url: shareUrl });
        track();
      } catch {
        /* partage annulé */
      }
    }
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {showFavorite && (
        <button type="button" className={cn(btn, fav && "border-gold/50 text-gold-text")} onClick={toggleFav} disabled={pending} aria-pressed={fav}>
          <Heart className={cn("size-3.5", fav && "fill-current")} aria-hidden /> {fav ? "Favori" : "Ajouter aux favoris"}
        </button>
      )}
      <button type="button" className={btn} onClick={copy}>
        {copied ? <Check className="size-3.5 text-positive" aria-hidden /> : <Copy className="size-3.5" aria-hidden />} Copier
      </button>
      <a className={btn} href={`https://wa.me/?text=${encodeURIComponent(fullText)}`} target="_blank" rel="noopener noreferrer" onClick={track}>
        <WhatsAppIcon className="size-3.5 text-[#25D366]" /> WhatsApp
      </a>
      {shareUrl && (
        <a className={btn} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" onClick={track}>
          <FacebookIcon className="size-3.5 text-[#1877F2]" /> Facebook
        </a>
      )}
      <button type="button" className={cn(btn, "sm:hidden")} onClick={nativeShare} aria-label="Plus d'options de partage">
        <Share2 className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
