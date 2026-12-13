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
import { FOUNDER, isFounderQuote } from "@/lib/content/founder";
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
  highlights?: string[] | null;
}

type Signature = "fondateur" | "auteur" | "aucune";

function initialSignature(quote?: EditableQuote): Signature {
  if (!quote || isFounderQuote(quote)) return "fondateur";
  return quote.author_name ? "auteur" : "aucune";
}

function QuoteForm({ quote, videos, onDone }: { quote?: EditableQuote; videos: VideoOption[]; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [signature, setSignature] = useState<Signature>(() => initialSignature(quote));
  const [pending, startTransition] = useTransition();
  const form = useForm<QuoteInput, unknown, QuoteValues>({
    resolver: zodResolver(quoteSchema),
    defaultValues: {
      text: quote?.text ?? "",
      // Nouvelle citation : signée par le fondateur
      authorName: quote ? (quote.author_name ?? "") : FOUNDER.name,
      authorVerified: quote ? quote.author_verified : true,
      sourceLabel: quote ? quote.source_label : FOUNDER.sourceLabel,
      sourceUrl: quote?.source_url ?? "",
      category: (quote?.category as QuoteInput["category"]) ?? "investissement",
      scheduledFor: quote?.scheduled_for ?? "",
      isPublished: quote?.is_published ?? true,
      videoId: quote?.video_id ?? "",
      highlights: (quote?.highlights ?? []).join("\n"),
    },
  });
  const { errors } = form.formState;

  const chooseSignature = (next: Signature) => {
    setSignature(next);
    const set = (authorName: string, authorVerified: boolean, sourceLabel: string) => {
      form.setValue("authorName", authorName);
      form.setValue("authorVerified", authorVerified);
      form.setValue("sourceLabel", sourceLabel);
      form.setValue("sourceUrl", "");
      form.clearErrors(["authorName", "authorVerified", "sourceLabel", "sourceUrl"]);
    };
    if (next === "fondateur") set(FOUNDER.name, true, FOUNDER.sourceLabel);
    else if (next === "aucune") set("", false, "");
    else if (signature !== "auteur") set("", false, "");
  };

  const onSubmit = form.handleSubmit(() => {
    setServerError(null);
    startTransition(async () => {
      // Saisie brute envoyée : le serveur la valide et la transforme lui-même
      const res = await saveQuoteAction(quote?.id ?? null, form.getValues());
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
        <Field
          id="highlights"
          label="Expressions en couleur sur l'image (facultatif)"
          hint="Une expression par ligne, recopiée telle quelle depuis la citation (4 au plus). Chacune prend sa couleur : orange, or, bleu, vert."
          error={errors.highlights?.message}
          className="sm:col-span-2"
        >
          <Textarea id="highlights" rows={2} placeholder={"la liberté financière\nla patience"} {...form.register("highlights")} />
        </Field>
        <Field
          id="signature"
          label="Signature"
          className="sm:col-span-2"
          hint={
            signature === "fondateur"
              ? `Signée ${FOUNDER.name} (${FOUNDER.handle}) : votre photo et votre nom figurent sur l'image à partager.`
              : signature === "auteur"
                ? "Citation d'une autre personne : indiquez une source qui permet de vérifier qu'elle l'a bien dite."
                : "Affichée sans nom d'auteur (votre en-tête reste sur l'image)."
          }
        >
          <NativeSelect id="signature" value={signature} onChange={(e) => chooseSignature(e.target.value as Signature)}>
            <option value="fondateur">Ma citation : signée {FOUNDER.name}</option>
            <option value="auteur">Citation d&apos;un autre auteur (source vérifiée)</option>
            <option value="aucune">Sans auteur</option>
          </NativeSelect>
        </Field>
        {signature === "auteur" && (
          <>
            <Field id="authorName" label="Auteur" error={errors.authorName?.message} hint="Uniquement si l'attribution est vérifiée.">
              <Input id="authorName" className="h-10" {...form.register("authorName")} />
            </Field>
            <Field id="sourceLabel" label="Source vérifiable" error={errors.sourceLabel?.message}>
              <Input id="sourceLabel" className="h-10" placeholder="Ex. : titre du livre, année" {...form.register("sourceLabel")} />
            </Field>
            <Field id="sourceUrl" label="Lien de la source" optional error={errors.sourceUrl?.message}>
              <Input id="sourceUrl" type="url" className="h-10" {...form.register("sourceUrl")} />
            </Field>
          </>
        )}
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
        <Field id="videoId" label="Vidéo à regarder" optional error={errors.videoId?.message} hint="Bouton « Voir la vidéo » sous l'image de la citation et dans la notification du matin." className="sm:col-span-2">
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
          {signature === "auteur" && <Checkbox id="authorVerified" label="Attribution vérifiée" {...form.register("authorVerified")} />}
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
