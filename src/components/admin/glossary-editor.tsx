"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { glossarySchema, slugify, type GlossaryInput, type GlossaryValues } from "@/lib/validation/cms";
import { saveGlossaryTermAction } from "@/server/actions/admin/cms";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";

export interface EditableTerm {
  id: string;
  term: string;
  slug: string;
  simple_definition: string;
  detailed_explanation: string;
  example: string;
  brvm_application: string;
  related_terms: string[];
  show_ebook_promo: boolean;
  is_published: boolean;
}

function TermForm({ term, onDone }: { term?: EditableTerm; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [slugTouched, setSlugTouched] = useState(Boolean(term));
  const form = useForm<GlossaryInput, unknown, GlossaryValues>({
    resolver: zodResolver(glossarySchema),
    defaultValues: {
      term: term?.term ?? "",
      slug: term?.slug ?? "",
      simpleDefinition: term?.simple_definition ?? "",
      detailedExplanation: term?.detailed_explanation ?? "",
      example: term?.example ?? "",
      brvmApplication: term?.brvm_application ?? "",
      relatedTerms: term?.related_terms.join(", ") ?? "",
      showEbookPromo: term?.show_ebook_promo ?? false,
      isPublished: term?.is_published ?? true,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await saveGlossaryTermAction(term?.id ?? null, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof GlossaryInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="term" label="Terme" error={errors.term?.message}>
          <Input
            id="term"
            className="h-10"
            {...form.register("term", {
              onChange: (e) => {
                if (!slugTouched) form.setValue("slug", slugify(e.target.value));
              },
            })}
          />
        </Field>
        <Field id="slug" label="Adresse de la page" error={errors.slug?.message} hint="/lexique/…">
          <Input id="slug" className="h-10" {...form.register("slug", { onChange: () => setSlugTouched(true) })} />
        </Field>
        <Field id="simpleDefinition" label="Définition simple" error={errors.simpleDefinition?.message} className="sm:col-span-2">
          <Textarea id="simpleDefinition" rows={3} {...form.register("simpleDefinition")} />
        </Field>
        <Field id="detailedExplanation" label="Explication détaillée" optional error={errors.detailedExplanation?.message} className="sm:col-span-2">
          <Textarea id="detailedExplanation" rows={4} {...form.register("detailedExplanation")} />
        </Field>
        <Field id="example" label="Exemple" optional error={errors.example?.message}>
          <Textarea id="example" rows={3} {...form.register("example")} />
        </Field>
        <Field id="brvmApplication" label="Application à la BRVM" optional error={errors.brvmApplication?.message}>
          <Textarea id="brvmApplication" rows={3} {...form.register("brvmApplication")} />
        </Field>
        <Field id="relatedTerms" label="Termes liés" optional hint="Séparés par des virgules." className="sm:col-span-2">
          <Input id="relatedTerms" className="h-10" {...form.register("relatedTerms")} />
        </Field>
        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:gap-6">
          <Checkbox id="isPublished" label="Publié" {...form.register("isPublished")} />
          <Checkbox id="showEbookPromo" label="Afficher la recommandation de l'ebook" {...form.register("showEbookPromo")} />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}

export function GlossaryEditorDialog({ term }: { term?: EditableTerm }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {term ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Nouveau terme
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{term ? `Modifier « ${term.term} »` : "Nouveau terme du lexique"}</DialogTitle>
            <DialogDescription>Le terme est consultable dans le lexique et sur sa page publique partageable.</DialogDescription>
          </DialogHeader>
          {open && <TermForm term={term} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
