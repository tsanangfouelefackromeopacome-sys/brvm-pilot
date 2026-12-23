"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Split } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { convertTradeForSplits, splitOperationsLabel } from "@/lib/finance/splits";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { transactionAmounts, transactionSchema, type TransactionInput, type TransactionValues } from "@/lib/validation/transaction";
import { createTransactionAction, updateTransactionAction } from "@/server/actions/portfolio";
import type { EditableTransaction, PortfolioOption, SecurityOption } from "./types";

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
  const [side, securityId, date, quantity, unitPrice, fees] = useWatch({ control: form.control, name: ["side", "securityId", "date", "quantity", "unitPrice", "fees"] });
  const selected = securities.find((s) => s.id === securityId);
  const q = Number(quantity);
  const p = Number(String(unitPrice).replace(",", "."));
  const f = Number(String(fees).replace(",", ".")) || 0;
  const amounts = q > 0 && p > 0 ? transactionAmounts(side === "vente" ? "vente" : "achat", q, p, f) : null;
  // Opération antérieure à un fractionnement : saisie en anciennes actions, convertie au calcul
  const splitConversion =
    selected?.splits?.length && /^\d{4}-\d{2}-\d{2}$/.test(date ?? "")
      ? convertTradeForSplits({ date, quantity: q > 0 ? q : 1, unitPrice: p > 0 ? p : 1 }, selected.splits, today())
      : null;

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
    form.register(name, { setValueAs: (v: unknown) => (typeof v === "string" ? v.replace(/\s/g, "").replace(",", ".") : v) });

  return (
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
          hint={
            selected?.lastPrice
              ? `Dernier cours connu : ${formatFCFA(selected.lastPrice)}${selected.priceIsDemo ? " (fictif)" : ""}${splitConversion ? ", en actions actuelles" : ""}`
              : undefined
          }
        >
          <Input id="unitPrice" inputMode="decimal" className="tabular h-10" aria-invalid={Boolean(errors.unitPrice)} {...decimalField("unitPrice")} />
        </Field>
        <Field id="fees" label="Frais de courtage (FCFA)" error={errors.fees?.message} hint="Commissions SGI, frais de bourse et taxes figurant sur l'avis d'opéré.">
          <Input id="fees" inputMode="decimal" className="tabular h-10" aria-invalid={Boolean(errors.fees)} {...decimalField("fees")} />
        </Field>
        <Field id="broker" label="SGI" optional error={errors.broker?.message}>
          <Input id="broker" className="h-10" placeholder="Nom de votre SGI" {...form.register("broker")} />
        </Field>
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

      {splitConversion && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold-soft px-3.5 py-3 text-sm">
          <Split className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
          <p>
            {amounts ? (
              <>
                {splitConversion.note} (prix équivalent : {formatFCFA(splitConversion.unitPrice, { decimals: 2 })} par action).
              </>
            ) : (
              <>Cette date précède {splitOperationsLabel(splitConversion.splits)}.</>
            )}{" "}
            Saisissez la quantité et le prix de votre avis d'opéré (anciennes actions) : le portefeuille les convertit en actions actuelles, la transaction enregistrée n'est pas modifiée.
          </p>
        </div>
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
  );
}
