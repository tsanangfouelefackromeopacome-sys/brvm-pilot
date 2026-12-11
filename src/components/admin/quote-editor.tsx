"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { QUOTE_CATEGORY_LABEL } from "@/lib/content/constants";
import { videoOptionLabel, type VideoOption } from "@/lib/content/videos";
import { QUOTE_CATEGORIES, quoteSchema, type QuoteInput, type QuoteValues } from "@/lib/validation/cms";
import { saveQuoteAction } from "@/server/actions/admin/cms";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";

export interface EditableQuote {
  id: string;
  text: string;
  author_name: string | null;
  author_verified: boolean;
  source_label: string;
  source_url: string | null;
  category: string;
  scheduled_for: string | null;
  is_published: boolean;
  video_id: string | null;
}

function QuoteForm({ quote, videos, onDone }: { quote?: EditableQuote; videos: VideoOption[]; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<QuoteInput, unknown, QuoteValues>({
    resolver: zodResolver(quoteSchema),
    defaultValues: {
      text: quote?.text ?? "",
      authorName: quote?.author_name ?? "",
      authorVerified: quote?.author_verified ?? false,
      sourceLabel: quote?.source_label ?? "",
      sourceUrl: quote?.source_url ?? "",
      category: (quote?.category as QuoteInput["category"]) ?? "investissement",
      scheduledFor: quote?.scheduled_for ?? "",
      isPublished: quote?.is_published ?? true,
      videoId: quote?.video_id ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await saveQuoteAction(quote?.id ?? null, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof QuoteInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="text" label="Citation" error={errors.text?.message} className="sm:col-span-2">
          <Textarea id="text" rows={4} {...form.register("text")} />
        </Field>
        <Field id="authorName" label="Auteur" optional error={errors.authorName?.message} hint="Laissez vide si l'attribution n'est pas vérifiée : la citation sera affichée sans auteur.">
          <Input id="authorName" className="h-10" {...form.register("authorName")} />
        </Field>
        <Field id="sourceLabel" label="Source vérifiable" optional error={errors.sourceLabel?.message}>
          <Input id="sourceLabel" className="h-10" placeholder="Ex. : titre du livre, année" {...form.register("sourceLabel")} />
        </Field>
        <Field id="sourceUrl" label="Lien de la source" optional error={errors.sourceUrl?.message}>
          <Input id="sourceUrl" type="url" className="h-10" {...form.register("sourceUrl")} />
        </Field>
        <Field id="category" label="Thème" error={errors.category?.message}>
          <NativeSelect id="category" {...form.register("category")}>
            {QUOTE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {QUOTE_CATEGORY_LABEL[c] ?? c}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="scheduledFor" label="Citation du jour le" optional error={errors.scheduledFor?.message} hint="Sinon, rotation automatique.">
          <Input id="scheduledFor" type="date" className="h-10" {...form.register("scheduledFor")} />
        </Field>
        <Field id="videoId" label="Vidéo à regarder" optional error={errors.videoId?.message} hint="Bouton « Voir la vidéo » sous la citation et dans la notification du matin." className="sm:col-span-2">
          <NativeSelect id="videoId" {...form.register("videoId")}>
            <option value="">Automatique : la vidéo la plus récente</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {videoOptionLabel(v)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="space-y-3 self-end">
          <Checkbox id="authorVerified" label="Attribution vérifiée" {...form.register("authorVerified")} />
          {errors.authorVerified && <p className="text-xs text-negative">{errors.authorVerified.message}</p>}
          <Checkbox id="isPublished" label="Publiée" {...form.register("isPublished")} />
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

export function QuoteEditorDialog({ quote, videos }: { quote?: EditableQuote; videos: VideoOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {quote ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Nouvelle citation
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{quote ? "Modifier la citation" : "Nouvelle citation"}</DialogTitle>
            <DialogDescription>Aucune citation n'est attribuée à une personnalité sans vérification de la source.</DialogDescription>
          </DialogHeader>
          {open && <QuoteForm quote={quote} videos={videos} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
