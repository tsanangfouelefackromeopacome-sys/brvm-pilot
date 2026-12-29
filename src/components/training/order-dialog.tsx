"use client";

import { ArrowDownLeft, ArrowUpRight, Loader2 } from "lucide-react";
import { useId, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { FeeSchedule } from "@/lib/finance/fees";
import { estimateOrder } from "@/lib/finance/training";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { placeTrainingOrderAction } from "@/server/actions/training";

export interface OrderSecurity {
  securityId: string;
  symbol: string;
  name: string;
  price: number;
  suspended: boolean;
}

/** Fenêtre « Passer un ordre fictif » : estimation des frais avant l'envoi, exécution par la base. */
export function TrainingOrderButton({
  portfolioId,
  securities,
  sessionDate,
  schedule,
  brokerName,
  cash,
  held,
  initial,
  label = "Passer un ordre",
  variant = "default",
}: {
  portfolioId: string;
  securities: OrderSecurity[];
  sessionDate: string | null;
  schedule: FeeSchedule | null;
  brokerName: string;
  cash: number;
  /** Actions détenues par titre (actions d'aujourd'hui) */
  held: Record<string, number>;
  initial?: { securityId: string; side: "achat" | "vente" };
  label?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"achat" | "vente">(initial?.side ?? "achat");
  const [securityId, setSecurityId] = useState(initial?.securityId ?? "");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const tradable = securities.filter((s) => !s.suspended);
  const choices = side === "vente" ? tradable.filter((s) => (held[s.securityId] ?? 0) > 0) : tradable;
  const security = securities.find((s) => s.securityId === securityId) ?? null;
  const qty = Number(quantity.replace(/\s/g, ""));
  const estimate = useMemo(
    () => estimateOrder({ side, quantity: qty, price: security?.price ?? null, schedule, cash, held: held[securityId] ?? 0 }),
    [side, qty, security, schedule, cash, held, securityId],
  );
  const unavailable = !sessionDate || !schedule || tradable.length === 0;

  const changeSide = (next: "achat" | "vente") => {
    setSide(next);
    setError(null);
    if (next === "vente" && !(held[securityId] > 0)) setSecurityId("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await placeTrainingOrderAction({ portfolioId, securityId, side, quantity: qty });
      if (!res.ok) return setError(res.error);
      toast.success(`${res.message} ${qty} ${security?.symbol} à ${formatFCFA(res.data?.price ?? 0)}, frais ${formatFCFA(res.data?.fees ?? 0, { decimals: 2 })}.`);
      setOpen(false);
      setQuantity("");
    });
  };

  const openWith = () => {
    setSide(initial?.side ?? "achat");
    setSecurityId(initial?.securityId ?? "");
    setQuantity("");
    setError(null);
    setOpen(true);
  };

  return (
    <>
      <Button variant={variant} size={variant === "ghost" ? "sm" : "lg"} onClick={openWith}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="grid gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>Ordre fictif</DialogTitle>
              <DialogDescription>
                {sessionDate
                  ? `Exécuté au cours de clôture officiel de la séance du ${formatDate(sessionDate)} (Bulletin Officiel de la Cote), avec les frais de ${brokerName}. Argent fictif : aucun ordre n'est transmis à une SGI.`
                  : "Aucun cours officiel n'est disponible pour le moment : les ordres reprendront dès la publication du prochain Bulletin Officiel de la Cote."}
              </DialogDescription>
            </DialogHeader>
            {!unavailable && (
              <>
                <div role="radiogroup" aria-label="Sens de l'ordre" className="grid grid-cols-2 gap-2">
                  {(["achat", "vente"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={side === s}
                      onClick={() => changeSide(s)}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors",
                        side === s ? (s === "achat" ? "border-positive bg-positive-soft text-positive" : "border-negative bg-negative-soft text-negative") : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {s === "achat" ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
                      {s === "achat" ? "Acheter" : "Vendre"}
                    </button>
                  ))}
                </div>
                <Field id={`${id}-titre`} label="Société">
                  <NativeSelect id={`${id}-titre`} value={securityId} onChange={(e) => setSecurityId(e.target.value)}>
                    <option value="">{side === "vente" && choices.length === 0 ? "Aucune action à vendre" : "Choisir une société…"}</option>
                    {choices.map((s) => (
                      <option key={s.securityId} value={s.securityId}>
                        {s.symbol} · {s.name} — {formatFCFA(s.price)}
                        {side === "vente" ? ` (${held[s.securityId]} détenue${held[s.securityId] > 1 ? "s" : ""})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field id={`${id}-qte`} label="Nombre d'actions">
                  <Input id={`${id}-qte`} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-10" placeholder="Ex. 10" />
                </Field>
                {estimate && (
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg border bg-muted/20 p-3 text-sm" aria-live="polite">
                    <dt className="text-muted-foreground">Montant brut</dt>
                    <dd className="tabular text-right">{formatFCFA(estimate.gross)}</dd>
                    {estimate.fees?.lines.map((l) => (
                      <div key={l.label} className="contents">
                        <dt className="text-xs text-muted-foreground">{l.label}</dt>
                        <dd className="tabular text-right text-xs">{formatFCFA(l.amount, { decimals: 2 })}</dd>
                      </div>
                    ))}
                    <dt className="font-medium">{side === "achat" ? "Total débité" : "Total crédité"}</dt>
                    <dd className="tabular text-right font-medium">{formatFCFA(estimate.net, { decimals: 2 })}</dd>
                    <dt className="text-muted-foreground">Liquidités fictives après l&apos;ordre</dt>
                    <dd className={cn("tabular text-right", estimate.cashAfter < 0 && "text-negative")}>{formatFCFA(estimate.cashAfter)}</dd>
                  </dl>
                )}
                {(error ?? estimate?.problem) && (
                  <p role="alert" className="text-sm text-negative">
                    {error ?? estimate?.problem}
                  </p>
                )}
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {unavailable ? "Fermer" : "Annuler"}
              </Button>
              {!unavailable && (
                <Button type="submit" disabled={pending || !estimate || Boolean(estimate.problem)}>
                  {pending && <Loader2 className="animate-spin" />} {side === "achat" ? "Acheter (fictif)" : "Vendre (fictif)"}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
