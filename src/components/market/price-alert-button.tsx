"use client";

import { Bell, BellRing, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDate, formatFCFA, formatPct } from "@/lib/format";
import { ALERT_KIND_LABEL, alertLabel, type AlertKind } from "@/lib/market/alerts";
import { cn } from "@/lib/utils";
import { createPriceAlertAction, deletePriceAlertAction } from "@/server/actions/price-alerts";
import type { PriceAlertItem } from "@/server/queries/alerts";

/** Proposition de seuil : 5 % au-dessus ou en dessous du dernier cours, arrondi au pas de cotation courant. */
function suggestion(kind: AlertKind, price: number | null) {
  if (kind === "variation") return "5";
  if (!price) return "";
  const target = price * (kind === "au_dessus" ? 1.05 : 0.95);
  const step = target >= 10_000 ? 100 : target >= 1_000 ? 25 : 5;
  return String(Math.round(target / step) * step);
}

/** Bouton « Alerte » d'une action : création d'une alerte de cours et liste des alertes du membre sur ce titre. */
export function PriceAlertButton({
  securityId,
  symbol,
  price,
  alerts,
  withLabel = false,
}: {
  securityId: string;
  symbol: string;
  price: number | null;
  alerts: PriceAlertItem[];
  withLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AlertKind>("au_dessus");
  const [threshold, setThreshold] = useState(() => suggestion("au_dessus", price));
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const active = alerts.filter((a) => !a.triggeredAt);
  const id = `alerte-${symbol}`;

  const changeKind = (next: AlertKind) => {
    setKind(next);
    setThreshold(suggestion(next, price));
    setError(undefined);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createPriceAlertAction({ securityId, kind, threshold: threshold.replace(/\s/g, "").replace(",", ".") });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(undefined);
      toast.success(res.data?.followed ? `Alerte créée ; ${symbol} est ajouté à vos favoris.` : "Alerte créée : vous serez prévenu après la séance concernée.");
    });
  };

  const remove = (alertId: string) =>
    startTransition(async () => {
      const res = await deletePriceAlertAction(alertId);
      if (res.ok) toast.success("Alerte supprimée.");
      else toast.error(res.error);
    });

  const Icon = active.length ? BellRing : Bell;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={withLabel ? undefined : `Alertes de cours ${symbol}${active.length ? ` (${active.length} active${active.length > 1 ? "s" : ""})` : ""}`}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          withLabel ? "h-9 border px-3" : "size-9 justify-center",
        )}
      >
        <Icon className={cn("size-4", active.length ? "text-gold" : "text-muted-foreground")} aria-hidden />
        {withLabel && (
          <>
            Alerte
            {active.length > 0 && <span className="rounded-full bg-gold-soft px-1.5 text-xs font-semibold text-gold-text">{active.length}</span>}
          </>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Alerte de cours · {symbol}</DialogTitle>
            <DialogDescription>
              Vous êtes prévenu dans l&apos;application et sur vos appareils dès qu&apos;un cours de clôture publié après la création remplit la condition. L&apos;alerte se
              déclenche une seule fois. {price != null && <>Dernier cours : {formatFCFA(price)}.</>}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3" noValidate>
            <Field id={`${id}-type`} label="Me prévenir quand">
              <NativeSelect id={`${id}-type`} value={kind} onChange={(e) => changeKind(e.target.value as AlertKind)}>
                {(Object.keys(ALERT_KIND_LABEL) as AlertKind[]).map((k) => (
                  <option key={k} value={k}>
                    {ALERT_KIND_LABEL[k].replace(/^Le cours /, "le cours ")}
                    {k === "variation" ? " … en une séance" : " …"}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field
              id={`${id}-seuil`}
              label={kind === "variation" ? "Variation (en %, à la hausse ou à la baisse)" : "Seuil (en FCFA)"}
              error={error}
              hint={kind === "variation" ? "Entre 0,5 et 50 %." : undefined}
            >
              <Input
                id={`${id}-seuil`}
                inputMode="decimal"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-seuil-erreur` : kind === "variation" ? `${id}-seuil-aide` : undefined}
                className="h-10"
                required
              />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={pending || !threshold.trim()}>
                Créer l&apos;alerte
              </Button>
            </DialogFooter>
          </form>
          {alerts.length > 0 && (
            <div className="border-t pt-3">
              <h3 className="text-sm font-medium">Vos alertes sur {symbol}</h3>
              <ul className="mt-2 divide-y text-sm">
                {alerts.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className={cn(a.triggeredAt && "text-muted-foreground")}>{alertLabel(a.kind, a.threshold)}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.triggeredAt
                          ? `Déclenchée le ${formatDate(a.triggeredSession)} : clôture à ${formatFCFA(a.triggeredPrice)}${a.triggeredChangePct != null ? ` (${formatPct(a.triggeredChangePct, { signed: true })})` : ""}`
                          : `Active depuis le ${formatDate(a.createdAt)}${a.referencePrice != null ? `, cours de ${formatFCFA(a.referencePrice)} à la création` : ""}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(a.id)}
                      disabled={pending}
                      aria-label={`Supprimer l'alerte « ${alertLabel(a.kind, a.threshold)} »`}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
