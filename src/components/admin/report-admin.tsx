"use client";

import { CalendarPlus, Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { prepareMonthlyReportAction, saveReportTextAction } from "@/server/actions/admin/reports";

/** Correction du titre et du résumé d'un bilan (le texte corrigé n'est plus remplacé automatiquement). */
export function ReportTextEditor({ id, title, summary }: { id: string; title: string; summary: string }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ title, summary });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    startTransition(async () => {
      const res = await saveReportTextAction(id, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        setOpen(false);
      } else {
        setServerError(res.error);
        setErrors(res.fieldErrors ?? {});
      }
    });
  };

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden /> Modifier le texte
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Modifier le texte du bilan</DialogTitle>
            <DialogDescription>Les chiffres de l&apos;image restent ceux du bulletin officiel. Après correction, le texte n&apos;est plus remplacé par les mises à jour automatiques.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="space-y-4">
            {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
            <Field id={`title-${id}`} label="Titre" error={errors.title?.[0]}>
              <Input id={`title-${id}`} className="h-10" value={values.title} onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))} />
            </Field>
            <Field id={`summary-${id}`} label="Résumé" hint="Un paragraphe par bloc, séparés par une ligne vide." error={errors.summary?.[0]}>
              <Textarea id={`summary-${id}`} rows={14} value={values.summary} onChange={(e) => setValues((v) => ({ ...v, summary: e.target.value }))} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Prépare tout de suite le bilan du mois écoulé (rédaction par l'IA : jusqu'à une minute). */
export function PrepareMonthButton({ label }: { label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await prepareMonthlyReportAction();
          if (res.ok) toast.success(res.message ?? "Bilan prêt.");
          else toast.error(res.error);
        })
      }
    >
      <CalendarPlus className={pending ? "animate-pulse" : undefined} aria-hidden /> {pending ? "Préparation (jusqu'à 1 min)…" : label}
    </Button>
  );
}
