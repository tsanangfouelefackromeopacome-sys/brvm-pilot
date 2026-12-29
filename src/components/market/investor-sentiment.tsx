"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import {
  MIN_VOTERS,
  OPINION_LABELS,
  OPINIONS,
  SENTIMENT_DAYS,
  sentimentShares,
  type Opinion,
  type SentimentCounts,
} from "@/lib/market/sentiment";
import { cn } from "@/lib/utils";
import {
  clearSentimentAction,
  setSentimentAction,
} from "@/server/actions/sentiment";

/** Couleurs : le gris « Conserver » sépare toujours le vert et le rouge (indiscernables pour certains daltoniens). */
const SWATCH: Record<Opinion, string> = {
  achat: "bg-positive",
  conserver: "bg-[#858993] dark:bg-[#6b7079]",
  vente: "bg-negative",
};

export function InvestorSentiment({
  securityId,
  symbol,
  counts,
  mine,
}: {
  securityId: string;
  symbol: string;
  counts: SentimentCounts;
  mine: { opinion: Opinion; until: string } | null;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Opinion | null>(mine?.opinion ?? null);
  const [pending, startTransition] = useTransition();
  const { total, shares } = sentimentShares(counts);
  const enough = total >= MIN_VOTERS;

  const run = (
    fn: () => Promise<{ ok: boolean; message?: string; error?: string }>,
  ) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        setOpen(false);
      } else toast.error(res.error ?? "Échec.");
    });

  return (
    <div className="space-y-4">
      {enough ? (
        <>
          <div
            className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={OPINIONS.map(
              (o) => `${OPINION_LABELS[o]} ${shares[o]} %`,
            ).join(", ")}
          >
            {OPINIONS.filter((o) => shares[o] > 0).map((o) => (
              <div
                key={o}
                className={cn(
                  "h-full first:rounded-l-full last:rounded-r-full",
                  SWATCH[o],
                )}
                style={{ width: `${shares[o]}%` }}
              />
            ))}
          </div>
          <ul className="space-y-1.5 text-sm">
            {OPINIONS.map((o) => (
              <li key={o} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={cn("size-2.5 rounded-sm", SWATCH[o])}
                  />
                  {OPINION_LABELS[o]}
                </span>
                <span className="tabular">
                  <span className="font-semibold">{shares[o]} %</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    ({counts[o]})
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            {total} votant{total > 1 ? "s" : ""} sur les {SENTIMENT_DAYS}{" "}
            derniers jours.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pas encore assez d&apos;avis pour afficher une tendance ({total} sur{" "}
          {MIN_VOTERS} au moins).
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {mine && (
          <p className="w-full text-sm">
            Votre avis :{" "}
            <span className="font-medium">{OPINION_LABELS[mine.opinion]}</span>
            <span className="text-xs text-muted-foreground">
              {" "}
              (compté jusqu&apos;au {formatDate(mine.until)})
            </span>
          </p>
        )}
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          {mine ? "Modifier votre avis" : "Donner votre avis"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Avis des membres de BRVM PILOT, et non de BRVM PILOT : ce n&apos;est ni
        un conseil ni une recommandation d&apos;investissement.
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Votre avis sur {symbol}</DialogTitle>
            <DialogDescription>
              Votre avis peut être modifié à tout moment. Il est compté pendant{" "}
              {SENTIMENT_DAYS} jours, puis il expire.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (choice)
                run(() => setSentimentAction({ securityId, opinion: choice }));
            }}
            className="space-y-4"
          >
            <fieldset className="space-y-2">
              <legend className="sr-only">Votre sentiment sur {symbol}</legend>
              {OPINIONS.map((o) => (
                <label
                  key={o}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm has-[:checked]:border-gold has-[:checked]:bg-gold-soft/30"
                >
                  <input
                    type="radio"
                    name="opinion"
                    value={o}
                    checked={choice === o}
                    onChange={() => setChoice(o)}
                    className="size-4 accent-[var(--gold)]"
                  />
                  {OPINION_LABELS[o]}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              {mine ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => run(() => clearSentimentAction(securityId))}
                >
                  Retirer mon avis
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={pending || !choice}>
                {pending && <Loader2 className="animate-spin" />} Voter
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
