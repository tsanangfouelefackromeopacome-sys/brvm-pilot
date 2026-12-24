"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Calculator, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GridSummary } from "@/components/sgi/grid-summary";
import { officialTariffFor, resolveFeeSchedule } from "@/lib/finance/fee-context";
import { MARKET_FEES, computeFees } from "@/lib/finance/fees";
import { adjustTradesForSplits, splitsLabelSince } from "@/lib/finance/splits";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { transactionAmounts, transactionSchema, type TransactionInput, type TransactionValues } from "@/lib/validation/transaction";
import { createTransactionAction, updateTransactionAction } from "@/server/actions/portfolio";
import { TariffDialog } from "./tariff-dialog";
import type { EditableTransaction, PortfolioOption, SecurityOption } from "./types";
import { useFeeContext } from "./use-fee-context";

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function TransactionForm({
  securities,
  portfolios,
  defaultPortfolioId,
  defaultSecurityId,
  initial,
  onDone,
}: {
  securities: SecurityOption[];
  portfolios: PortfolioOption[];
  defaultPortfolioId: string;
  defaultSecurityId?: string;
  initial?: EditableTransaction;
  onDone: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<TransactionInput, unknown, TransactionValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: initial
      ? {
          portfolioId: initial.portfolioId,
          securityId: initial.securityId,
          side: initial.side,
          date: initial.date,
          quantity: String(initial.quantity),
          unitPrice: String(initial.unitPrice),
          fees: String(initial.fees),
          broker: initial.broker ?? "",
          notes: initial.notes ?? "",
        }
      : {
          portfolioId: defaultPortfolioId,
          securityId: defaultSecurityId ?? "",
          side: "achat",
          date: today(),
          quantity: "",
          unitPrice: "",
          fees: "0",
          broker: "",
          notes: "",
        },
  });
  const { errors } = form.formState;
  const [side, securityId, date, quantity, unitPrice, fees, broker] = useWatch({
    control: form.control,
    name: ["side", "securityId", "date", "quantity", "unitPrice", "fees", "broker"],
  });
  const selected = securities.find((s) => s.id === securityId);
  const q = Number(quantity);
  const p = Number(String(unitPrice).replace(/\s/g, "").replace(",", "."));
  const f = Number(String(fees).replace(",", ".")) || 0;
  const op = side === "vente" ? "vente" : "achat";
  const amounts = q > 0 && p > 0 ? transactionAmounts(op, q, p, f) : null;

  // Opération antérieure à un fractionnement : saisie telle que sur l'avis d'opéré (anciennes
  // actions), convertie en actions d'aujourd'hui pour les calculs.
  const pastSplits = (selected?.splits ?? []).filter((s) => s.date <= today());
  const splitLabel = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? splitsLabelSince(pastSplits, date) : null;
  const converted =
    splitLabel && Number.isInteger(q) && q > 0 && p > 0
      ? adjustTradesForSplits(
          [{ id: "saisie", securityId: securityId ?? "", side: op, date: date!, quantity: q, unitPrice: p, fees: 0 }],
          new Map([[securityId ?? "", pastSplits]]),
          today(),
        )[0]
      : null;

  // Frais calculés d'après le tarif de la SGI (le vôtre, sa grille officielle ou vos opérations
  // passées). Pré-remplis tant que vous n'avez pas modifié le montant vous-même.
  const { ctx, reload } = useFeeContext();
  const [feesTouched, setFeesTouched] = useState(Boolean(initial));
  const [tariffOpen, setTariffOpen] = useState(false);
  const resolved = ctx ? resolveFeeSchedule(broker, ctx) : null;
  // Grille publiée de la SGI saisie, affichée dès que la SGI est reconnue
  const published = ctx ? officialTariffFor(broker, ctx) : null;
  const gross = q > 0 && p > 0 ? Math.round(q * p * 100) / 100 : 0;
  const estimate = resolved && gross > 0 ? computeFees(op, gross, resolved.schedule) : null;
  const estimateTotal = estimate?.total ?? null;
  const lastAuto = useRef<string | null>(null);

  useEffect(() => {
    if (initial || !ctx?.suggestedBroker || form.getValues("broker")) return;
    form.setValue("broker", ctx.suggestedBroker);
  }, [ctx, initial, form]);

  useEffect(() => {
    if (feesTouched) return;
    const next = estimateTotal !== null ? String(estimateTotal) : null;
    if (next !== null) {
      lastAuto.current = next;
      form.setValue("fees", next, { shouldValidate: Boolean(form.formState.errors.fees) });
    } else if (lastAuto.current !== null && form.getValues("fees") === lastAuto.current) {
      lastAuto.current = null;
      form.setValue("fees", "0");
    }
  }, [estimateTotal, feesTouched, form]);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = initial ? await updateTransactionAction(initial.id, values) : await createTransactionAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) {
          for (const [k, msgs] of Object.entries(res.fieldErrors)) form.setError(k as keyof TransactionInput, { message: msgs[0] });
        }
      }
    });
  });

  // Accepte la virgule décimale (saisie française) en la convertissant avant validation
  const decimalField = (name: "unitPrice" | "fees") =>
    form.register(name, {
      setValueAs: (v: unknown) => (typeof v === "string" ? v.replace(/\s/g, "").replace(",", ".") : v),
      ...(name === "fees" ? { onChange: () => setFeesTouched(true) } : {}),
    });

  const applyEstimate = () => {
    if (estimateTotal === null) return;
    lastAuto.current = String(estimateTotal);
    form.setValue("fees", String(estimateTotal), { shouldValidate: true });
    setFeesTouched(false);
  };
  const autoApplied = estimate !== null && !feesTouched;
  const differs = estimate !== null && Math.abs(f - estimate.total) > 0.005;

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && <FormAlert kind="error">{serverError}</FormAlert>}

        <Controller
          control={form.control}
          name="side"
          render={({ field }) => (
            <div role="radiogroup" aria-label="Type d'opération" className="grid grid-cols-2 gap-1 rounded-lg border p-1">
              {(["achat", "vente"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={field.value === s}
                  onClick={() => field.onChange(s)}
                  className={cn(
                    "h-9 rounded-md text-sm font-medium transition-colors",
                    field.value === s ? (s === "achat" ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative") : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s === "achat" ? "Achat" : "Vente"}
                </button>
              ))}
            </div>
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="securityId" label="Société" error={errors.securityId?.message} className="sm:col-span-2">
            <NativeSelect id="securityId" aria-invalid={Boolean(errors.securityId)} {...form.register("securityId")}>
              <option value="" disabled>
                Choisir une société…
              </option>
              {securities.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="date" label="Date de l'opération" error={errors.date?.message}>
            <Input id="date" type="date" max={today()} className="h-10" aria-invalid={Boolean(errors.date)} {...form.register("date")} />
          </Field>
          <Field id="quantity" label="Quantité (actions)" error={errors.quantity?.message}>
            <Input id="quantity" type="number" inputMode="numeric" min={1} step={1} className="tabular h-10" aria-invalid={Boolean(errors.quantity)} {...form.register("quantity")} />
          </Field>
          <Field
            id="unitPrice"
            label="Prix unitaire (FCFA)"
            error={errors.unitPrice?.message}
            hint={selected?.lastPrice ? `Dernier cours connu : ${formatFCFA(selected.lastPrice)}${selected.priceIsDemo ? " (fictif)" : ""}` : undefined}
          >
            <Input id="unitPrice" inputMode="decimal" className="tabular h-10" aria-invalid={Boolean(errors.unitPrice)} {...decimalField("unitPrice")} />
          </Field>
          <Field id="broker" label="SGI" optional error={errors.broker?.message}>
            <Input id="broker" list="broker-liste" autoComplete="off" className="h-10" placeholder="Ex. : FGI, EIC, SGI Bénin…" {...form.register("broker")} />
            <datalist id="broker-liste">
              {ctx?.brokers.map((b) => (
                <option key={b.id} value={b.name} />
              ))}
            </datalist>
          </Field>
          <Field id="fees" label="Frais de courtage (FCFA)" error={errors.fees?.message} hint={estimate ? undefined : "Commissions SGI, frais de bourse et taxes figurant sur l'avis d'opéré."}>
            <Input id="fees" inputMode="decimal" className="tabular h-10" aria-invalid={Boolean(errors.fees)} {...decimalField("fees")} />
          </Field>
          <div className="space-y-2 rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground sm:col-span-2" aria-live="polite">
            {estimate && resolved ? (
              <p>
                <Calculator className="mr-1 inline size-3.5 text-gold-text" aria-hidden />
                {autoApplied ? "Calculé selon" : "Selon"} {resolved.label}
                {resolved.origin === "officiel" && published?.tariff.exclTax ? " (hors taxes)" : ""} :{" "}
                {estimate.lines.length === 1 ? `${estimate.effectivePct.toLocaleString("fr-FR")} % de ${formatFCFA(gross, { decimals: 2 })}` : estimate.lines.map((l) => `${l.label} ${formatFCFA(l.amount, { decimals: 2 })}`).join(" + ")}{" "}
                = <strong className="text-foreground">{formatFCFA(estimate.total, { decimals: 2 })}</strong>
                {autoApplied ? ". Modifiable si votre avis d'opéré indique un autre montant." : "."}
                {!autoApplied && differs && (
                  <button type="button" onClick={applyEstimate} className="ml-1 font-medium text-gold-text underline underline-offset-2">
                    Appliquer ce montant
                  </button>
                )}
              </p>
            ) : resolved ? (
              <p>Tarif trouvé ({resolved.label}) : saisissez la quantité et le prix pour calculer les frais.</p>
            ) : (
              <p>
                {broker?.trim() ? "Aucun tarif connu pour cette SGI." : "Indiquez votre SGI pour calculer les frais automatiquement."} Les commissions BRVM ({MARKET_FEES.brvmPct.toLocaleString("fr-FR")} %) et DC/BR (
                {MARKET_FEES.dcbrPct.toLocaleString("fr-FR")} %) s&apos;appliquent à toutes les SGI ; s&apos;y ajoute le courtage propre à votre SGI.
              </p>
            )}
            {ctx && (
              <button type="button" onClick={() => setTariffOpen(true)} className="font-medium text-gold-text underline underline-offset-2">
                {resolved?.origin === "mine" ? "Modifier mon tarif" : "Enregistrer mon tarif ou importer ma fiche de tarification"}
              </button>
            )}
          </div>
          {published && (
            <GridSummary
              actorId={published.actorId}
              shortName={published.shortName}
              tariff={published.tariff}
              newTab
              className="rounded-lg border bg-muted/30 px-3 py-2.5 sm:col-span-2"
            />
          )}
          {portfolios.length > 1 && (
            <Field id="portfolioId" label="Portefeuille" error={errors.portfolioId?.message}>
              <NativeSelect id="portfolioId" {...form.register("portfolioId")}>
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field id="notes" label="Notes" optional error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="notes" rows={2} placeholder="Ex. : renforcement après résultats annuels" {...form.register("notes")} />
          </Field>
        </div>

        {splitLabel && (
          <p className="rounded-lg border border-gold/30 bg-gold-soft/40 px-3 py-2.5 text-xs" role="note">
            Opération antérieure au fractionnement {selected?.symbol} ({splitLabel}) : saisissez la quantité et le prix de votre avis
            d&apos;opéré.
            {converted && converted.quantity !== q
              ? ` Ils seront convertis pour les calculs : ${converted.quantity.toLocaleString("fr-FR")} actions d'aujourd'hui à ${formatFCFA(converted.unitPrice, { decimals: 2 })}, même montant payé.`
              : " Ils seront convertis en actions d'aujourd'hui pour les calculs, même montant payé."}
          </p>
        )}

        <div className="rounded-lg border bg-muted/30 p-3 text-sm" aria-live="polite">
          {amounts ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">
                {side === "vente" ? "Montant net encaissé" : "Coût total (frais inclus)"}
              </span>
              <span className="tabular font-semibold">{formatFCFA(amounts.total, { decimals: 2 })}</span>
            </div>
          ) : (
            <span className="text-muted-foreground">Saisissez la quantité et le prix pour voir le montant total.</span>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
            Annuler
          </Button>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {initial ? "Enregistrer les modifications" : side === "vente" ? "Enregistrer la vente" : "Enregistrer l'achat"}
          </Button>
        </div>
      </form>
      {ctx && tariffOpen && (
        <TariffDialog
          open={tariffOpen}
          onOpenChange={setTariffOpen}
          brokers={ctx.brokers}
          initialBroker={resolved?.origin === "mine" ? ctx.mine.find((m) => m.id === resolved.tariffId)?.brokerName : broker || ctx.suggestedBroker}
          initialSchedule={resolved?.origin === "officiel" ? null : resolved?.schedule}
          aiAvailable={ctx.aiAvailable}
          importsLeft={ctx.importsLeft}
          onSaved={() => {
            reload();
            setFeesTouched(false);
          }}
        />
      )}
    </>
  );
}
