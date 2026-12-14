"use client";

import { Plus, RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VIDEO_THEME_CODES, VIDEO_THEMES } from "@/lib/videos/youtube";
import {
  addVideoAction,
  addVideoChannelAction,
  addVideoPlaylistAction,
  runVideoCollectionAction,
  setVideoThemeAction,
} from "@/server/actions/admin/videos";
import type { ActionResult } from "@/server/actions/types";

function useRun() {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>, onOk?: () => void) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Opération effectuée.");
        onOk?.();
      } else toast.error(res.error);
    });
  return { pending, run };
}

export function RunVideoCollectionButton() {
  const { pending, run } = useRun();
  return (
    <Button type="button" variant="outline" disabled={pending} onClick={() => run(runVideoCollectionAction)}>
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Recherche en cours…" : "Chercher maintenant"}
    </Button>
  );
}

export function AddVideoChannelForm() {
  const [value, setValue] = useState("");
  const { pending, run } = useRun();
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addVideoChannelAction(value), () => setValue(""));
      }}
    >
      <label htmlFor="chaine-youtube" className="sr-only">
        Chaîne YouTube à suivre
      </label>
      <Input
        id="chaine-youtube"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={200}
        required
        placeholder="@nom, UC… ou lien de la chaîne"
        className="h-10 min-w-0 flex-1"
      />
      <Button type="submit" className="h-10" disabled={pending || value.trim().length < 5}>
        <Plus aria-hidden /> Suivre la chaîne
      </Button>
    </form>
  );
}

export function AddVideoPlaylistForm() {
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const { pending, run } = useRun();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => addVideoPlaylistAction({ url, description }),
          () => {
            setUrl("");
            setDescription("");
          },
        );
      }}
    >
      <label htmlFor="parcours-lien" className="text-xs text-muted-foreground">
        Lien de la playlist YouTube
      </label>
      <Input
        id="parcours-lien"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        maxLength={300}
        required
        placeholder="https://www.youtube.com/playlist?list=PL…"
        className="h-10"
      />
      <label htmlFor="parcours-presentation" className="text-xs text-muted-foreground">
        Ce que le parcours apprend (facultatif, 300 caractères au plus)
      </label>
      <Input
        id="parcours-presentation"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={300}
        placeholder="Ex. Les bases : actions, obligations, dividendes"
        className="h-10"
      />
      <Button type="submit" className="h-10 justify-self-start" disabled={pending || url.trim().length < 10}>
        <Plus aria-hidden /> Ajouter le parcours
      </Button>
    </form>
  );
}

export function AddVideoForm() {
  const [url, setUrl] = useState("");
  const [publishedOn, setPublishedOn] = useState("");
  const [theme, setTheme] = useState("");
  const { pending, run } = useRun();
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_10rem_12rem_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => addVideoAction({ url, publishedOn, theme }),
          () => {
            setUrl("");
            setPublishedOn("");
            setTheme("");
          },
        );
      }}
    >
      <Input aria-label="Lien de la vidéo YouTube" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300} required placeholder="https://youtu.be/…" className="h-10" />
      <Input aria-label="Date de publication (si la clé YouTube n'est pas configurée)" type="date" value={publishedOn} onChange={(e) => setPublishedOn(e.target.value)} className="h-10" />
      <NativeSelect aria-label="Thème" value={theme} onChange={(e) => setTheme(e.target.value)}>
        <option value="">Thème automatique</option>
        {VIDEO_THEME_CODES.map((t) => (
          <option key={t} value={t}>
            {VIDEO_THEMES[t].label}
          </option>
        ))}
      </NativeSelect>
      <Button type="submit" className="h-10" disabled={pending || url.trim().length < 5}>
        <Plus aria-hidden /> Ajouter
      </Button>
    </form>
  );
}

export function VideoThemeSelect({ id, theme, locked }: { id: string; theme: string; locked: boolean }) {
  const { pending, run } = useRun();
  return (
    <NativeSelect
      aria-label={locked ? "Thème (choisi par l'administration)" : "Thème (attribué automatiquement)"}
      defaultValue={theme}
      disabled={pending}
      onChange={(e) => run(() => setVideoThemeAction(id, e.target.value))}
      className="h-8 w-52 text-xs"
    >
      {VIDEO_THEME_CODES.map((t) => (
        <option key={t} value={t}>
          {VIDEO_THEMES[t].label}
        </option>
      ))}
    </NativeSelect>
  );
}
