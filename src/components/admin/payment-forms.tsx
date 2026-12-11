"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reviewSubscriptionAction, updatePlanAction } from "@/server/actions/admin/payments";

/** Durées d'accès proposées ; 0 = sans limite de durée */
export const ACCESS_DURATIONS = [
  { value: "1", label: "1 mois" },
  { value: "3", label: "3 mois" },
  { value: "6", label: "6 mois" },
  { value: "12", label: "12 mois" },
  { value: "24", label: "24 mois" },
  { value: "0", label: "Sans limite" },
];

export function ReviewRequestForm({ subscriptionId }: { subscriptionId: string }) {
  const [months, setMonths] = useState("12");
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  const [pending, startTransition] = useTransition();
  const submit = (approve: boolean) =>
    startTransition(async () => {
      const res = await reviewSubscriptionAction({ subscriptionId, approve, months, note });
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)]">
        <label className="space-y-1 text-xs text-muted-foreground">
          Durée
          <NativeSelect value={months} onChange={(e) => setMonths(e.target.value)}>
            {ACCESS_DURATIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Note (visible par l'utilisateur en cas de refus)
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-10" />
        </label>
      </div>
      <CheckboxField
        id={`verifie-${subscriptionId}`}
        label="J'ai vérifié cet achat (code ou numéro de commande, montant) dans le tableau de bord de la boutique ou du prestataire."
        checked={verified}
        onChange={(e) => setVerified(e.target.checked)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending || !verified} onClick={() => submit(true)}>
          Valider et activer
        </Button>
        <Button type="button" size="sm" variant="outline" className="text-negative hover:text-negative" disabled={pending} onClick={() => submit(false)}>
          Refuser
        </Button>
      </div>
    </div>
  );
}

export function PlanSettingsForm({ plan }: { plan: { id: string; name: string; price_fcfa: number; purchase_url: string | null; is_active: boolean } }) {
  const [price, setPrice] = useState(String(plan.price_fcfa));
  const [url, setUrl] = useState(plan.purchase_url ?? "");
  const [active, setActive] = useState(plan.is_active);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)_auto_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updatePlanAction({ planId: plan.id, priceFcfa: price, purchaseUrl: url, isActive: active });
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      <label className="space-y-1 text-xs text-muted-foreground">
        Prix (FCFA)
        <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className="h-10 tabular-nums" />
      </label>
      <label className="space-y-1 text-xs text-muted-foreground">
        Lien de paiement (prestataire externe, https)
        <Input value={url} onChange={(e) => setUrl(e.target.value)} type="url" placeholder="https://…" className="h-10" />
      </label>
      <div className="h-10 content-center">
        <CheckboxField id={`actif-${plan.id}`} label="Active" checked={active} onChange={(e) => setActive(e.target.checked)} />
      </div>
      <Button type="submit" variant="outline" className="h-10" disabled={pending}>
        Enregistrer
      </Button>
    </form>
  );
}
