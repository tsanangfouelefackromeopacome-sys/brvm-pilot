"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { subscriptionRequestSchema, type SubscriptionRequestInput } from "@/lib/validation/subscription";
import { requestSubscriptionAction } from "@/server/actions/subscription";

interface PlanOption {
  code: "premium" | "expert";
  name: string;
  priceLabel: string;
  externalUrl: string | null;
}

export function SubscriptionRequestForm({ plans, defaultPlan, mobileMoneyInstructions }: { plans: PlanOption[]; defaultPlan: string; mobileMoneyInstructions: string | null }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const initial = plans.find((p) => p.code === defaultPlan) ?? plans[0];
  const form = useForm<SubscriptionRequestInput>({
    resolver: zodResolver(subscriptionRequestSchema),
    defaultValues: {
      planCode: initial.code,
      method: initial.externalUrl ? "lien_externe" : "mobile_money",
      reference: "",
      confirm: false as unknown as true,
    },
  });
  const { errors } = form.formState;
  const planCode = useWatch({ control: form.control, name: "planCode" });
  const method = useWatch({ control: form.control, name: "method" });
  const plan = plans.find((p) => p.code === planCode) ?? initial;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await requestSubscriptionAction(values);
      if (res.ok) toast.success(res.message);
      else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof SubscriptionRequestInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="planCode" label="Formule" error={errors.planCode?.message}>
          <NativeSelect id="planCode" {...form.register("planCode")}>
            {plans.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name} — {p.priceLabel}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="method" label="Moyen de paiement utilisé" error={errors.method?.message}>
          <NativeSelect id="method" {...form.register("method")}>
            {plan.externalUrl && <option value="lien_externe">Paiement en ligne (lien sécurisé)</option>}
            {mobileMoneyInstructions && <option value="mobile_money">Mobile Money</option>}
          </NativeSelect>
        </Field>
      </div>

      <div className="rounded-xl border bg-muted/40 p-4 text-sm">
        <p className="font-medium">1. Effectuez le paiement de {plan.priceLabel}</p>
        {method === "lien_externe" && plan.externalUrl ? (
          <a href={plan.externalUrl} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ size: "sm" }), "mt-3")}>
            Ouvrir la page de paiement sécurisée <ExternalLink aria-hidden />
          </a>
        ) : mobileMoneyInstructions ? (
          <p className="mt-2 whitespace-pre-line text-muted-foreground">{mobileMoneyInstructions}</p>
        ) : (
          <p className="mt-2 text-muted-foreground">Ce moyen de paiement n'est pas disponible pour cette formule.</p>
        )}
        <p className="mt-4 font-medium">2. Déclarez la référence de votre transaction</p>
        <p className="mt-1 text-muted-foreground">Elle figure dans le SMS ou le reçu de paiement. Votre accès est activé après vérification par notre équipe.</p>
      </div>

      <Field id="reference" label="Référence de la transaction" error={errors.reference?.message}>
        <Input id="reference" className="h-10" autoComplete="off" placeholder="Ex. : CI241211.1530.A12345" {...form.register("reference")} />
      </Field>
      <div>
        <Checkbox id="confirm" label="Je confirme avoir effectué ce paiement. Je n'ai saisi aucune donnée de carte bancaire sur BRVM PILOT." {...form.register("confirm")} />
        {errors.confirm && <p className="mt-1 text-xs text-negative">{errors.confirm.message}</p>}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Envoi…" : "Envoyer ma demande"}
      </Button>
    </form>
  );
}
