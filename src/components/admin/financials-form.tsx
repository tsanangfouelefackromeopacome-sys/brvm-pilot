"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  financialsSchema,
  type FinancialsInput,
  type FinancialsValues,
} from "@/lib/validation/financials";
import { saveCompanyFinancialsAction } from "@/server/actions/admin/financials";

/** Saisie des comptes d'un exercice depuis les états financiers officiels (remplace l'exercice s'il existe). */
export function FinancialsForm({ companyId }: { companyId: string }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<FinancialsInput, unknown, FinancialsValues>({
    resolver: zodResolver(financialsSchema),
    defaultValues: {
      companyId,
      fiscalYear: String(new Date().getUTCFullYear() - 1),
      unit: "millions",
      revenue: "",
      netIncome: "",
      equity: "",
      sharesOutstanding: "",
      sourceLabel: "",
      sourceUrl: "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await saveCompanyFinancialsAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        form.reset({
          ...form.getValues(),
          revenue: "",
          netIncome: "",
          equity: "",
        });
      } else {
        setServerError(res.error);
        if (res.fieldErrors)
          for (const [k, m] of Object.entries(res.fieldErrors))
            form.setError(k as keyof FinancialsInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          id="fin-year"
          label="Exercice"
          error={errors.fiscalYear?.message}
        >
          <Input
            id="fin-year"
            inputMode="numeric"
            className="tabular h-10"
            {...form.register("fiscalYear")}
          />
        </Field>
        <Field
          id="fin-unit"
          label="Unité des montants du document"
          error={errors.unit?.message}
          className="sm:col-span-2"
        >
          <NativeSelect id="fin-unit" {...form.register("unit")}>
            <option value="millions">Millions de FCFA</option>
            <option value="milliers">Milliers de FCFA</option>
            <option value="fcfa">FCFA</option>
          </NativeSelect>
        </Field>
        <Field
          id="fin-revenue"
          label="Chiffre d'affaires (banques : produit net bancaire)"
          error={errors.revenue?.message}
          optional
        >
          <Input
            id="fin-revenue"
            inputMode="decimal"
            className="tabular h-10"
            {...form.register("revenue")}
          />
        </Field>
        <Field
          id="fin-net"
          label="Résultat net"
          error={errors.netIncome?.message}
          hint="Négatif en cas de perte (ex. -250)."
          optional
        >
          <Input
            id="fin-net"
            inputMode="decimal"
            className="tabular h-10"
            {...form.register("netIncome")}
          />
        </Field>
        <Field
          id="fin-equity"
          label="Capitaux propres"
          error={errors.equity?.message}
          hint="Hors subventions d'investissement et provisions réglementées (SYSCOHADA : ligne CP moins CL et CM)."
          optional
        >
          <Input
            id="fin-equity"
            inputMode="decimal"
            className="tabular h-10"
            {...form.register("equity")}
          />
        </Field>
        <Field
          id="fin-shares"
          label="Nombre d'actions à la clôture"
          error={errors.sharesOutstanding?.message}
          hint="En unités, pas dans l'unité des montants."
          optional
          className="sm:col-span-3"
        >
          <Input
            id="fin-shares"
            inputMode="numeric"
            className="tabular h-10 sm:max-w-xs"
            {...form.register("sharesOutstanding")}
          />
        </Field>
        <Field
          id="fin-label"
          label="Document source"
          error={errors.sourceLabel?.message}
          hint="Ex. Rapport annuel 2025, comptes consolidés certifiés."
          className="sm:col-span-3"
        >
          <Input
            id="fin-label"
            className="h-10"
            {...form.register("sourceLabel")}
          />
        </Field>
        <Field
          id="fin-url"
          label="Lien du document officiel"
          error={errors.sourceUrl?.message}
          hint="Page brvm.org ou site de la société où le document est publié."
          className="sm:col-span-3"
        >
          <Input
            id="fin-url"
            type="url"
            className="h-10"
            {...form.register("sourceUrl")}
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Enregistrer
          l&apos;exercice
        </Button>
      </div>
    </form>
  );
}
