"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Sparkles } from "lucide-react";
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
import { videoOptionLabel, type VideoOption } from "@/lib/content/videos";
import { postSchema, type PostInput, type PostValues } from "@/lib/validation/cms";
import { savePostAction } from "@/server/actions/admin/cms";

export interface EditablePost {
  id: string;
  category_id: string;
  title: string;
  body: string;
  author_name: string | null;
  author_verified: boolean;
  source_label: string;
  source_url: string | null;
  image_url: string | null;
  publish_date: string;
  status: string;
  ai_generated: boolean;
  validated_by: string | null;
  video_id: string | null;
}

function PostForm({ categories, videos, post, onDone }: { categories: { id: string; name: string }[]; videos: VideoOption[]; post?: EditablePost; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const needsValidation = Boolean(post?.ai_generated && !post.validated_by);
  const form = useForm<PostInput, unknown, PostValues>({
    resolver: zodResolver(postSchema),
    defaultValues: {
      categoryId: post?.category_id ?? "",
      title: post?.title ?? "",
      body: post?.body ?? "",
      authorName: post?.author_name ?? "",
      authorVerified: post?.author_verified ?? false,
      sourceLabel: post?.source_label ?? "",
      sourceUrl: post?.source_url ?? "",
      imageUrl: post?.image_url ?? "",
      publishDate: post?.publish_date ?? new Date().toISOString().slice(0, 10),
      status: post?.status === "programme" ? "publie" : ((post?.status as PostInput["status"]) ?? "brouillon"),
      humanValidated: false,
      videoId: post?.video_id ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await savePostAction(post?.id ?? null, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof PostInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      {needsValidation && (
        <p className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold-soft p-3 text-xs">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-gold-text" aria-hidden />
          Suggestion générée par l'IA : relisez attentivement le texte, vérifiez chaque fait et chaque attribution avant de la valider.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="categoryId" label="Catégorie" error={errors.categoryId?.message}>
          <NativeSelect id="categoryId" {...form.register("categoryId")}>
            <option value="" disabled>
              Choisir…
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="publishDate" label="Date de publication" error={errors.publishDate?.message} hint="Une date future programme la publication.">
          <Input id="publishDate" type="date" className="h-10" {...form.register("publishDate")} />
        </Field>
        <Field id="title" label="Titre" error={errors.title?.message} className="sm:col-span-2">
          <Input id="title" className="h-10" {...form.register("title")} />
        </Field>
        <Field id="body" label="Texte" error={errors.body?.message} hint="Mise en forme : ## titre, - liste, **gras**." className="sm:col-span-2">
          <Textarea id="body" rows={8} {...form.register("body")} />
        </Field>
        <Field id="authorName" label="Auteur" optional error={errors.authorName?.message} hint="Uniquement si l'attribution est vérifiée et sourcée.">
          <Input id="authorName" className="h-10" {...form.register("authorName")} />
        </Field>
        <Field id="sourceLabel" label="Source" optional error={errors.sourceLabel?.message}>
          <Input id="sourceLabel" className="h-10" placeholder="Ex. : livre, entretien, rapport (année)" {...form.register("sourceLabel")} />
        </Field>
        <Field id="sourceUrl" label="Lien de la source" optional error={errors.sourceUrl?.message}>
          <Input id="sourceUrl" type="url" className="h-10" {...form.register("sourceUrl")} />
        </Field>
        <Field id="imageUrl" label="Image (lien)" optional error={errors.imageUrl?.message}>
          <Input id="imageUrl" className="h-10" {...form.register("imageUrl")} />
        </Field>
        <div className="sm:col-span-2">
          <Checkbox id="authorVerified" label="J'ai vérifié l'attribution de l'auteur auprès de la source" {...form.register("authorVerified")} />
          {errors.authorVerified && <p className="mt-1 text-xs text-negative">{errors.authorVerified.message}</p>}
        </div>
        <Field id="videoId" label="Vidéo à regarder" optional error={errors.videoId?.message} hint="Bouton « Voir la vidéo » sous la publication." className="sm:col-span-2">
          <NativeSelect id="videoId" {...form.register("videoId")}>
            <option value="">Automatique : la vidéo la plus récente</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {videoOptionLabel(v)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="status" label="Statut" error={errors.status?.message}>
          <NativeSelect id="status" {...form.register("status")}>
            <option value="brouillon">Brouillon</option>
            <option value="publie">Publié (ou programmé)</option>
            <option value="depublie">Dépublié</option>
          </NativeSelect>
        </Field>
        {needsValidation && (
          <div className="self-end">
            <Checkbox id="humanValidated" label="J'ai relu et je valide ce contenu" {...form.register("humanValidated")} />
            {errors.humanValidated && <p className="mt-1 text-xs text-negative">{errors.humanValidated.message}</p>}
          </div>
        )}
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

export function PostEditorDialog({ categories, videos, post }: { categories: { id: string; name: string }[]; videos: VideoOption[]; post?: EditablePost }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {post ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Nouvelle publication
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{post ? "Modifier la publication" : "Nouvelle publication"}</DialogTitle>
            <DialogDescription>Les contenus publiés apparaissent dans BRVM Inspiration à la date indiquée.</DialogDescription>
          </DialogHeader>
          {open && <PostForm categories={categories} videos={videos} post={post} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
