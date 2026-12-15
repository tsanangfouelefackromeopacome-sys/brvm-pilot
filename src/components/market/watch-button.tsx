"use client";

import { Star } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleWatchlistAction } from "@/server/actions/watchlist";

export function WatchButton({
  securityId,
  symbol,
  followed,
  withLabel = false,
  onToggled,
}: {
  securityId: string;
  symbol: string;
  followed: boolean;
  withLabel?: boolean;
  onToggled?: (followed: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(followed);

  const toggle = () =>
    startTransition(async () => {
      setOptimistic(!optimistic);
      const res = await toggleWatchlistAction(securityId);
      if (!res.ok) toast.error(res.error);
      else {
        onToggled?.(Boolean(res.data?.followed));
        toast.success(res.data?.followed ? `${symbol} ajouté à vos favoris` : `${symbol} retiré de vos favoris`);
      }
    });

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={optimistic}
      aria-label={
        withLabel
          ? optimistic
            ? `Suivi : retirer ${symbol} des favoris`
            : `Suivre ${symbol} : ajouter aux favoris`
          : optimistic
            ? `Retirer ${symbol} des favoris`
            : `Ajouter ${symbol} aux favoris`
      }
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        withLabel ? "h-9 border px-3 hover:bg-muted" : "size-9 justify-center hover:bg-muted",
      )}
    >
      <Star className={cn("size-4", optimistic ? "fill-gold text-gold" : "text-muted-foreground")} aria-hidden />
      {withLabel && (optimistic ? "Suivi" : "Suivre")}
    </button>
  );
}
