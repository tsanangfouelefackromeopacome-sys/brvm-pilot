"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { detectVideoPlatform, videoPlatformLabel } from "@/lib/content/videos";
import { videoSchema, type VideoInput, type VideoValues } from "@/lib/validation/cms";
import { saveVideoAction } from "@/server/actions/admin/cms";

export interface EditableVideo {
  id: string;
  url: string;
  title: string;
  published_on: string;
  is_active: boolean;
}

function VideoForm({ video, onDone }: { video?: EditableVideo; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<VideoInput, unknown, VideoValues>({
    resolver: zodResolver(videoSchema),
    defaultValues: {
      url: video?.url ?? "",
      title: video?.title ?? "",
      publishedOn: video?.published_on ?? new Date().toISOString().slice(0, 10),
      isActive: video?.is_active ?? true,
    },
  });
  const { errors } = form.formState;
  const url = useWatch({ control: form.control, name: "url" });
  const platform = url ? detectVideoPlatform(url.trim()) : null;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await saveVideoAction(video?.id ?? null, values);
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof VideoInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field
        id="url"
        label="Lien de la vidéo"
        error={errors.url?.message}
        hint={platform ? `Plateforme reconnue : ${videoPlatformLabel(platform)}.` : "Copiez le lien depuis le bouton « Partager » de TikTok, YouTube, Facebook ou Instagram."}
      >
        <Input id="url" type="url" inputMode="url" className="h-10" placeholder="https://www.tiktok.com/@podcastopulence/video/…" {...form.register("url")} />
      </Field>
      <Field id="title" label="Titre affiché" error={errors.title?.message} hint="Ex. : « Comment lire un dividende ? »">
        <Input id="title" className="h-10" {...form.register("title")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="publishedOn" label="Date de publication" error={errors.publishedOn?.message} hint="La plus récente est proposée par défaut.">
          <Input id="publishedOn" type="date" className="h-10" {...form.register("publishedOn")} />
        </Field>
        <div className="self-end pb-2">
          <Checkbox id="isActive" label="Proposer cette vidéo aux membres" {...form.register("isActive")} />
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

export function VideoEditorDialog({ video }: { video?: EditableVideo }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {video ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Ajouter une vidéo
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{video ? "Modifier la vidéo" : "Nouvelle vidéo"}</DialogTitle>
            <DialogDescription>Le bouton « Voir la vidéo » renverra les membres vers cette publication.</DialogDescription>
          </DialogHeader>
          {open && <VideoForm video={video} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
