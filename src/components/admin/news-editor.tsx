"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Pencil, Plus } from "lucide-react";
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
import { newsSchema, type NewsInput, type NewsValues } from "@/lib/validation/news";
import { saveNewsAction } from "@/server/actions/admin/news";

export interface EditableNews {
  id: string;
  category: string;
  title: string;
  source_name: string;
  original_url: string | null;
  summary: string;
  published_at: string;
  status: string;
  imported: boolean;
}

/** Valeur pour <input type="datetime-local"> dans le fuseau du navigateur. */
function toLocalInput(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function NewsForm({ article, onDone }: { article?: EditableNews; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<NewsInput, unknown, NewsValues>({
    resolver: zodResolver(newsSchema),
    defaultValues: {
      category: (article?.category as NewsInput["category"]) ?? "actualites_brvm",
      title: article?.title ?? "",
      sourceName: article?.source_name ?? "",
      originalUrl: article?.original_url ?? "",
      summary: article?.summary ?? "",
      publishedAt: toLocalInput(article?.published_at),
      status: (article?.status as NewsInput["status"]) ?? "brouillon",
      summaryIsOriginal: false,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await saveNewsAction(article?.id ?? null, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof NewsInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      {article?.imported && (
        <p className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold-soft p-3 text-xs">
          <Info className="mt-0.5 size-3.5 shrink-0 text-gold-text" aria-hidden />
          Importé depuis un flux autorisé. Remplacez l&apos;extrait par un résumé rédigé avec vos propres mots, vérifiez le titre et la
          catégorie, puis publiez.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="category" label="Catégorie" error={errors.category?.message}>
          <NativeSelect id="category" {...form.register("category")}>
            {NEWS_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="publishedAt" label="Date de l'article" error={errors.publishedAt?.message}>
          <Input id="publishedAt" type="datetime-local" className="h-10" {...form.register("publishedAt")} />
        </Field>
        <Field id="title" label="Titre" error={errors.title?.message} className="sm:col-span-2">
          <Input id="title" className="h-10" {...form.register("title")} />
        </Field>
        <Field id="summary" label="Résumé" error={errors.summary?.message} hint="Rédigé avec vos propres mots, 800 caractères maximum. Ne copiez pas l'article." className="sm:col-span-2">
          <Textarea id="summary" rows={5} {...form.register("summary")} />
        </Field>
        <Field id="sourceName" label="Source" error={errors.sourceName?.message}>
          <Input id="sourceName" className="h-10" placeholder="Ex. : site officiel de la BRVM" {...form.register("sourceName")} />
        </Field>
        <Field id="originalUrl" label="Lien de l'article original" error={errors.originalUrl?.message}>
          <Input id="originalUrl" type="url" className="h-10" placeholder="https://…" {...form.register("originalUrl")} />
        </Field>
        <Field id="status" label="Statut" error={errors.status?.message}>
          <NativeSelect id="status" {...form.register("status")}>
            <option value="brouillon">Brouillon</option>
            <option value="publie">Publiée</option>
            <option value="archive">Archivée</option>
          </NativeSelect>
        </Field>
        <div className="self-end">
          <Checkbox id="summaryIsOriginal" label="Le résumé est rédigé avec mes propres mots" {...form.register("summaryIsOriginal")} />
          {errors.summaryIsOriginal && <p className="mt-1 text-xs text-negative">{errors.summaryIsOriginal.message}</p>}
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

export function NewsEditorDialog({ article }: { article?: EditableNews }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {article ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Nouvelle actualité
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{article ? "Modifier l'actualité" : "Nouvelle actualité"}</DialogTitle>
            <DialogDescription>Un résumé original et un lien vers la source : jamais l&apos;article complet.</DialogDescription>
          </DialogHeader>
          {open && <NewsForm article={article} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
