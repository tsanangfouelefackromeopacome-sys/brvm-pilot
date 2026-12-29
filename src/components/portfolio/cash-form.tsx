"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  cashMovementSchema,
  type CashMovementInput,
  type CashMovementValues,
} from "@/lib/validation/cash";
import {
  createCashMovementAction,
  deleteCashMovementAction,
} from "@/server/actions/cash";

const decimal = (v: unknown) =>
  typeof v === "string" ? v.replace(/\s/g, "").replace(",", ".") : v;

const KIND_HINTS: Record<CashMovementInput["kind"], string> = {
  depot:
    "Argent versé sur votre compte chez la SGI (virement, Mobile Money, chèque, espèces).",
  retrait:
    "Argent retiré de votre compte vers votre banque ou votre téléphone.",
  frais:
    "Frais prélevés par la SGI hors opérations de bourse : tenue de compte, droits de garde…",
  solde_depart:
    "Le solde espèces de votre relevé SGI à la fin de cette journée. Les opérations jusqu'à cette date sont déjà dedans : seules celles des jours suivants seront comptées.",
};

function CashForm({
  portfolios,
  defaultPortfolioId,
  withStart,
  onDone,
}: {
  portfolios: { id: string; name: string }[];
  defaultPortfolioId: string;
  /** Portefeuilles qui ont déjà un solde de départ */
  withStart: string[];
  onDone: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<CashMovementInput, unknown, CashMovementValues>({
    resolver: zodResolver(cashMovementSchema),
    defaultValues: {
      portfolioId: defaultPortfolioId,
      kind: "depot",
      date: new Date().toISOString().slice(0, 10),
      amount: "",
      notes: "",
    },
  });
  const { errors } = form.formState;
  const kind = form.watch("kind");
  const portfolioId = form.watch("portfolioId");
  const startTaken = withStart.includes(portfolioId);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await createCashMovementAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors)
          for (const [k, m] of Object.entries(res.fieldErrors))
            form.setError(k as keyof CashMovementInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        {portfolios.length > 1 && (
          <Field
            id="cash-portfolio"
            label="Portefeuille"
            error={errors.portfolioId?.message}
            className="sm:col-span-2"
          >
            <NativeSelect id="cash-portfolio" {...form.register("portfolioId")}>
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <Field
          id="cash-kind"
          label="Type de mouvement"
          error={errors.kind?.message}
          hint={KIND_HINTS[kind]}
          className="sm:col-span-2"
        >
          <NativeSelect
            id="cash-kind"
            aria-describedby={
              errors.kind ? "cash-kind-erreur" : "cash-kind-aide"
            }
            {...form.register("kind")}
          >
            <option value="depot">Dépôt</option>
            <option value="retrait">Retrait</option>
            <option value="frais">
              Frais du compte (tenue de compte, droits de garde…)
            </option>
            <option value="solde_depart" disabled={startTaken}>
              Solde de départ{startTaken ? " (déjà enregistré)" : ""}
            </option>
          </NativeSelect>
        </Field>
        <Field
          id="cash-date"
          label={kind === "solde_depart" ? "Date du relevé" : "Date"}
          error={errors.date?.message}
        >
          <Input
            id="cash-date"
            type="date"
            className="h-10"
            aria-invalid={Boolean(errors.date)}
            {...form.register("date")}
          />
        </Field>
        <Field
          id="cash-amount"
          label="Montant (FCFA)"
          error={errors.amount?.message}
        >
          <Input
            id="cash-amount"
            inputMode="decimal"
            className="tabular h-10"
            aria-invalid={Boolean(errors.amount)}
            {...form.register("amount", { setValueAs: decimal })}
          />
        </Field>
        <Field id="cash-notes" label="Notes" optional className="sm:col-span-2">
          <Textarea id="cash-notes" rows={2} {...form.register("notes")} />
        </Field>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          disabled={pending}
        >
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Enregistrer
        </Button>
      </div>
    </form>
  );
}

export function AddCashMovementButton({
  portfolios,
  defaultPortfolioId,
  withStart,
  label = "Ajouter un mouvement",
  variant = "outline",
}: {
  portfolios: { id: string; name: string }[];
  defaultPortfolioId: string;
  withStart: string[];
  label?: string;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  if (!portfolios.length) return null;
  return (
    <>
      <Button variant={variant} size="sm" onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Mouvement d&apos;espèces</DialogTitle>
            <DialogDescription>
              Reportez les montants de votre relevé espèces SGI. Les achats,
              ventes et dividendes enregistrés sont pris en compte
              automatiquement.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <CashForm
              portfolios={portfolios}
              defaultPortfolioId={defaultPortfolioId}
              withStart={withStart}
              onDone={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteCashMovementButton({
  id,
  label,
}: {
  id: string;
  label: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Supprimer ${label}`}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Supprimer ${label} ?`)) return;
        startTransition(async () => {
          const res = await deleteCashMovementAction(id);
          if (res.ok) toast.success(res.message ?? "Supprimé.");
          else toast.error(res.error);
        });
      }}
    >
      <Trash2 className="text-negative" />
    </Button>
  );
}
