"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NEWS_CATEGORIES } from "@/lib/content/constants";
import { newsSourceSchema, type NewsSourceInput, type NewsSourceValues } from "@/lib/validation/news";
import { createNewsSourceAction, syncNewsSourceNowAction } from "@/server/actions/admin/news";

function SourceForm({ onDone }: { onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<NewsSourceInput, unknown, NewsSourceValues>({
    resolver: zodResolver(newsSourceSchema),
    defaultValues: { name: "", url: "", licenseNote: "", newsCategory: "actualites_brvm", authorizationConfirmed: false as unknown as true },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await createNewsSourceAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Source enregistrée.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof NewsSourceInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="name" label="Nom de la source" error={errors.name?.message}>
        <Input id="name" className="h-10" {...form.register("name")} />
      </Field>
      <Field id="url" label="Adresse du flux RSS ou Atom" error={errors.url?.message} hint="https uniquement. Les adresses internes sont refusées.">
        <Input id="url" type="url" className="h-10" placeholder="https://…" {...form.register("url")} />
      </Field>
      <Field id="newsCategory" label="Catégorie par défaut" error={errors.newsCategory?.message}>
        <NativeSelect id="newsCategory" {...form.register("newsCategory")}>
          {NEWS_CATEGORIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        id="licenseNote"
        label="Autorisation de réutilisation"
        error={errors.licenseNote?.message}
        hint="Qui l'a accordée, quand, et dans quelles conditions (ex. : conditions d'utilisation du flux, accord écrit)."
      >
        <Textarea id="licenseNote" rows={3} {...form.register("licenseNote")} />
      </Field>
      <div>
        <Checkbox
          id="authorizationConfirmed"
          label="Je confirme que la réutilisation de ce flux est autorisée"
          hint="Les articles importés arrivent en brouillon et sont publiés seulement après relecture."
          {...form.register("authorizationConfirmed")}
        />
        {errors.authorizationConfirmed && <p className="mt-1 text-xs text-negative">{errors.authorizationConfirmed.message}</p>}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer la source"}
        </Button>
      </div>
    </form>
  );
}

export function NewsSourceDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Ajouter un flux RSS
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nouveau flux autorisé</DialogTitle>
            <DialogDescription>Seuls les flux dont la réutilisation est autorisée peuvent être déclarés.</DialogDescription>
          </DialogHeader>
          {open && <SourceForm onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SyncSourceButton({ sourceId }: { sourceId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await syncNewsSourceNowAction(sourceId);
          if (res.ok) toast.success(res.message ?? "Synchronisation terminée.");
          else toast.error(res.error);
        })
      }
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Synchronisation…" : "Synchroniser"}
    </Button>
  );
}
