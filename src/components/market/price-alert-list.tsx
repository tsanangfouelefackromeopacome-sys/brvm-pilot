"use client";

import { Bell, BellRing, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { formatDate, formatFCFA, formatPct } from "@/lib/format";
import { alertLabel } from "@/lib/market/alerts";
import { cn } from "@/lib/utils";
import { deletePriceAlertAction } from "@/server/actions/price-alerts";
import type { PriceAlertItem } from "@/server/queries/alerts";

/** Toutes les alertes de cours du membre (actives puis déclenchées), avec suppression. */
export function PriceAlertList({ alerts }: { alerts: PriceAlertItem[] }) {
  const [pending, startTransition] = useTransition();
  if (!alerts.length) {
    return (
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Bell className="mt-0.5 size-4 shrink-0" aria-hidden />
        Aucune alerte pour le moment. Touchez la cloche à côté d&apos;une société (ici ou sur sa fiche) pour être prévenu quand son cours franchit un seuil ou varie fortement.
      </p>
    );
  }
  const remove = (id: string) =>
    startTransition(async () => {
      const res = await deletePriceAlertAction(id);
      if (res.ok) toast.success("Alerte supprimée.");
      else toast.error(res.error);
    });
  return (
    <ul className="divide-y text-sm">
      {alerts.map((a) => (
        <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
          <div className="flex min-w-0 gap-2.5">
            {a.triggeredAt ? <Bell className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> : <BellRing className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />}
            <div className="min-w-0">
              <p className={cn(a.triggeredAt && "text-muted-foreground")}>
                <Link href={`/marche/${a.symbol}`} className="font-medium text-foreground hover:underline">
                  {a.symbol}
                </Link>{" "}
                · {alertLabel(a.kind, a.threshold)}
              </p>
              <p className="text-xs text-muted-foreground">
                {a.triggeredAt
                  ? `Déclenchée le ${formatDate(a.triggeredSession)} : clôture à ${formatFCFA(a.triggeredPrice)}${a.triggeredChangePct != null ? ` (${formatPct(a.triggeredChangePct, { signed: true })})` : ""}`
                  : `Active depuis le ${formatDate(a.createdAt)}${a.referencePrice != null ? `, cours de ${formatFCFA(a.referencePrice)} à la création` : ""}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => remove(a.id)}
            disabled={pending}
            aria-label={`Supprimer l'alerte ${a.symbol} « ${alertLabel(a.kind, a.threshold)} »`}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
