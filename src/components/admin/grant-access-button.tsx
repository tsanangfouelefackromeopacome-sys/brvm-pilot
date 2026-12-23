"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ACCESS_DURATIONS } from "@/components/admin/payment-forms";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { PaidPlanCode } from "@/lib/payments/plans";
import { grantSubscriptionAction } from "@/server/actions/admin/payments";

interface PlanChoice {
  code: PaidPlanCode;
  name: string;
}

/**
 * Activation d'une offre pour un membre qui a contacté le fondateur après son achat.
 * L'administrateur vérifie l'achat lui-même (tableau de bord de la boutique) avant d'activer.
 */
export function GrantAccessButton({ userId, email, plans }: { userId: string; email: string; plans: PlanChoice[] }) {
  const [open, setOpen] = useState(false);
  const [planCode, setPlanCode] = useState<PlanChoice["code"]>(plans[0]?.code ?? "premium");
  const [months, setMonths] = useState("12");
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  const [pending, startTransition] = useTransition();
  if (plans.length === 0) return null;

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setVerified(false);
      setNote("");
    }
  };

  const submit = () =>
    startTransition(async () => {
      const res = await grantSubscriptionAction({ userId, planCode, months, note });
      if (res.ok) {
        toast.success(res.message);
        close(false);
      } else toast.error(res.error);
    });

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Activer une offre
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Activer une offre</DialogTitle>
            <DialogDescription>Pour {email}, après avoir vérifié son achat dans le tableau de bord de la boutique.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs text-muted-foreground">
              Offre
              <NativeSelect value={planCode} onChange={(e) => setPlanCode(e.target.value as PlanChoice["code"])}>
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="block space-y-1 text-xs text-muted-foreground">
              Durée de l&apos;accès
              <NativeSelect value={months} onChange={(e) => setMonths(e.target.value)}>
                {ACCESS_DURATIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="block space-y-1 text-xs text-muted-foreground">
              Note interne (facultatif, ex. numéro de commande)
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-10" />
            </label>
            <CheckboxField
              id={`achat-verifie-${userId}`}
              label="J'ai vérifié l'achat de ce membre dans le tableau de bord de la boutique."
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Annuler
            </Button>
            <Button type="button" disabled={pending || !verified} onClick={submit}>
              {pending ? "Activation…" : "Activer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
