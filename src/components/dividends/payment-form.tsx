"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { dividendPaymentSchema, type DividendPaymentInput, type DividendPaymentValues } from "@/lib/validation/dividend";
import { createDividendPaymentAction } from "@/server/actions/dividends";

export interface PaymentPrefill {
  securityId: string;
  dividendId?: string | null;
  paymentDate?: string;
  sharesHeld?: number;
  grossAmount?: number;
  withholdingTax?: number;
  netAmount?: number;
  label?: string;
}

const decimal = (v: unknown) => (typeof v === "string" ? v.replace(/\s/g, "").replace(",", ".") : v);
const round2 = (n: number) => Math.round(n * 100) / 100;

function PaymentForm({
  securities,
  prefill,
  defaultPortfolioId,
  onDone,
}: {
  securities: { id: string; symbol: string; name: string }[];
  prefill?: PaymentPrefill;
  defaultPortfolioId: string | null;
  onDone: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const gross = prefill?.grossAmount != null ? String(prefill.grossAmount) : "";
  const form = useForm<DividendPaymentInput, unknown, DividendPaymentValues>({
    resolver: zodResolver(dividendPaymentSchema),
    defaultValues: {
      securityId: prefill?.securityId ?? "",
      dividendId: prefill?.dividendId ?? null,
      portfolioId: defaultPortfolioId,
      paymentDate: prefill?.paymentDate ?? new Date().toISOString().slice(0, 10),
      sharesHeld: prefill?.sharesHeld != null ? String(prefill.sharesHeld) : "",
      grossAmount: gross,
      withholdingTax: prefill?.withholdingTax != null ? String(prefill.withholdingTax) : "0",
      netAmount: prefill?.netAmount != null ? String(prefill.netAmount) : gross,
      notes: "",
    },
  });
  const { errors } = form.formState;

  // Net = brut − retenue, recalculé quand l'un des deux change (modifiable ensuite)
  const syncNet = () => {
    const g = Number(decimal(form.getValues("grossAmount")));
    const t = Number(decimal(form.getValues("withholdingTax")));
    if (Number.isFinite(g) && Number.isFinite(t) && g >= t) form.setValue("netAmount", String(round2(g - t)));
  };

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await createDividendPaymentAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof DividendPaymentInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      {prefill?.label && <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">{prefill.label}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="securityId" label="Société" error={errors.securityId?.message} className="sm:col-span-2">
          {prefill?.dividendId ? (
            <Input id="securityId" readOnly className="h-10" value={(() => { const s = securities.find((x) => x.id === prefill.securityId); return s ? `${s.symbol} — ${s.name}` : ""; })()} />
          ) : (
            <NativeSelect id="securityId" {...form.register("securityId")}>
              <option value="" disabled>
                Choisir une société…
              </option>
              {securities.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="paymentDate" label="Date de paiement" error={errors.paymentDate?.message}>
          <Input id="paymentDate" type="date" className="h-10" {...form.register("paymentDate")} />
        </Field>
        <Field id="sharesHeld" label="Actions détenues" error={errors.sharesHeld?.message}>
          <Input id="sharesHeld" type="number" min={1} step={1} inputMode="numeric" className="tabular h-10" {...form.register("sharesHeld")} />
        </Field>
        <Field id="grossAmount" label="Montant brut (FCFA)" error={errors.grossAmount?.message}>
          <Input id="grossAmount" inputMode="decimal" className="tabular h-10" {...form.register("grossAmount", { setValueAs: decimal, onChange: syncNet })} />
        </Field>
        <Field id="withholdingTax" label="Retenue à la source (FCFA)" error={errors.withholdingTax?.message} hint="Indiquée sur le relevé de votre SGI (IRVM).">
          <Input id="withholdingTax" inputMode="decimal" className="tabular h-10" {...form.register("withholdingTax", { setValueAs: decimal, onChange: syncNet })} />
        </Field>
        <Field id="netAmount" label="Montant net perçu (FCFA)" error={errors.netAmount?.message} className="sm:col-span-2">
          <Input id="netAmount" inputMode="decimal" className="tabular h-10" {...form.register("netAmount", { setValueAs: decimal })} />
        </Field>
        <Field id="notes" label="Notes" optional className="sm:col-span-2">
          <Textarea id="notes" rows={2} {...form.register("notes")} />
        </Field>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Enregistrer le dividende
        </Button>
      </div>
    </form>
  );
}

export function PaymentDialog({
  open,
  onOpenChange,
  ...props
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  securities: { id: string; symbol: string; name: string }[];
  prefill?: PaymentPrefill;
  defaultPortfolioId: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Dividende perçu</DialogTitle>
          <DialogDescription>Reportez les montants figurant sur le relevé de votre SGI. Ils servent au calcul de votre rendement réellement perçu.</DialogDescription>
        </DialogHeader>
        {open && <PaymentForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
