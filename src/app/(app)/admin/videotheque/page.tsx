import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { SectionCard } from "@/components/common/section-card";
import { NativeSelect } from "@/components/forms/native-select";
import { AddVideoChannelForm, AddVideoForm, AddVideoPlaylistForm, RunVideoCollectionButton, VideoThemeSelect } from "@/components/admin/video-library-admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { playlistUrl, watchUrl } from "@/lib/videos/youtube";
import {
  deleteVideoChannelAction,
  deleteVideoPlaylistAction,
  setVideoChannelEnabledAction,
  setVideoPlaylistEnabledAction,
  setVideoStatusAction,
} from "@/server/actions/admin/videos";
import { youtubeApiKey } from "@/server/jobs/videos";

export const metadata: Metadata = { title: "Vidéothèque · Administration" };

const PAGE_SIZE = 30;
const FILTERS: Record<string, string> = { visibles: "Vidéos visibles", masquees: "Vidéos masquées", fondateur: "Vidéos du fondateur", toutes: "Toutes" };
const SOURCE_LABEL: Record<string, string> = { chaine: "Chaîne suivie", recherche: "Recherche YouTube", manuel: "Ajout manuel", parcours: "Parcours" };

export default async function AdminVideothequePage({ searchParams }: { searchParams: Promise<{ filtre?: string; page?: string }> }) {
  const sp = await searchParams;
  const filter = sp.filtre && FILTERS[sp.filtre] ? sp.filtre : "visibles";
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const supabase = await createClient();
  let q = supabase
    .from("brvm_videos")
    .select("id, youtube_id, title, channel_title, published_at, is_founder, theme, theme_locked, source, status, embeddable", { count: "exact" })
    .order("published_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (filter === "visibles") q = q.eq("status", "visible");
  else if (filter === "masquees") q = q.eq("status", "masquee");
  else if (filter === "fondateur") q = q.eq("is_founder", true);
  const [{ data: videos, count }, { data: channels }, { data: playlists }] = await Promise.all([
    q,
    supabase.from("video_channels").select("id, channel_id, title, is_founder, is_enabled, last_checked_at, last_error, backfilled_at").order("is_founder", { ascending: false }).order("created_at"),
    supabase
      .from("video_playlists")
      .select("id, playlist_id, title, channel_title, description, is_enabled, last_checked_at, last_error, video_playlist_items(count)")
      .order("position")
      .order("created_at"),
  ]);
  const total = count ?? 0;
  const hasKey = Boolean(youtubeApiKey());

  return (
    <div className="space-y-6">
      <SectionCard title="Fonctionnement">
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Chaque heure, l&apos;application lit les nouvelles vidéos des chaînes suivies (flux RSS public de YouTube) et ne garde que
            celles qui parlent de la BRVM (sur la chaîne du fondateur : toutes les vidéos d&apos;investissement).
          </p>
          <p className={hasKey ? "text-positive" : "text-muted-foreground"}>
            {hasKey
              ? "Clé YouTube configurée : les vidéos « BRVM » des autres chaînes sont aussi recherchées sur tout YouTube, et l'historique de chaque chaîne suivie est repris une fois (une chaîne par passage). Si YouTube ne sert pas le flux RSS d'une chaîne, ses dernières vidéos sont lues avec la clé."
              : "Clé YouTube non configurée : seules les chaînes ci-dessous sont lues (les 15 dernières vidéos de chaque chaîne à chaque passage). Ajoutez YOUTUBE_API_KEY dans Vercel pour chercher sur tout YouTube."}
          </p>
          <RunVideoCollectionButton />
        </div>
      </SectionCard>

      <SectionCard title="Chaînes suivies">
        <div className="space-y-4">
          <AddVideoChannelForm />
          <ul className="divide-y">
            {(channels ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {c.title || c.channel_id}{" "}
                    {c.is_founder && (
                      <Badge variant="outline" className="border-gold/40 text-gold-text">
                        Fondateur
                      </Badge>
                    )}{" "}
                    {!c.is_enabled && <Badge variant="outline">Suspendue</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.last_checked_at ? `Lue le ${formatDateTime(c.last_checked_at)}` : "Pas encore lue"}
                    {c.backfilled_at && " · historique complet repris"}
                  </p>
                  {c.last_error && <p className="text-xs text-negative">{c.last_error}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`https://www.youtube.com/channel/${c.channel_id}`}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:bg-muted"
                  >
                    Ouvrir <ExternalLink className="size-3" aria-hidden />
                  </a>
                  <ConfirmActionButton action={setVideoChannelEnabledAction.bind(null, c.id, !c.is_enabled)} label={c.is_enabled ? "Suspendre" : "Reprendre"} />
                  {!c.is_founder && (
                    <ConfirmActionButton
                      action={deleteVideoChannelAction.bind(null, c.id)}
                      label="Retirer"
                      destructive
                      confirmTitle="Ne plus suivre cette chaîne ?"
                      confirmText="Les vidéos déjà reprises restent dans la vidéothèque ; masquez-les une par une si besoin."
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </SectionCard>

      <SectionCard title="Parcours pour débuter">
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Playlists d&apos;initiation affichées en tête de la rubrique, dans l&apos;ordre choisi par leur auteur (comme des leçons). Leurs
            vidéos sont reprises sans filtre de mots-clés ; chaque parcours est relu une fois par jour.
          </p>
          <ul className="divide-y">
            {(playlists ?? []).map((p) => {
              const n = p.video_playlist_items[0]?.count ?? 0;
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {p.title} {!p.is_enabled && <Badge variant="outline">Suspendu</Badge>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.channel_title || "Chaîne inconnue"} · {n} vidéo{n > 1 ? "s" : ""} ·{" "}
                      {p.last_checked_at ? `lu le ${formatDateTime(p.last_checked_at)}` : "pas encore lu"}
                    </p>
                    {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                    {p.last_error && <p className="text-xs text-negative">{p.last_error}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={playlistUrl(p.playlist_id)}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:bg-muted"
                    >
                      Ouvrir <ExternalLink className="size-3" aria-hidden />
                    </a>
                    <ConfirmActionButton action={setVideoPlaylistEnabledAction.bind(null, p.id, !p.is_enabled)} label={p.is_enabled ? "Suspendre" : "Réafficher"} />
                    <ConfirmActionButton
                      action={deleteVideoPlaylistAction.bind(null, p.id)}
                      label="Retirer"
                      destructive
                      confirmTitle="Retirer ce parcours ?"
                      confirmText="Le parcours disparaît de la rubrique ; ses vidéos restent dans la vidéothèque."
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <AddVideoPlaylistForm />
        </div>
      </SectionCard>

      <SectionCard title="Ajouter une vidéo précise">
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Pour une vidéo que la recherche n&apos;a pas retenue. Le titre et la chaîne sont lus sur YouTube ; sans clé, indiquez la date de
            publication.
          </p>
          <AddVideoForm />
        </div>
      </SectionCard>

      <section className="space-y-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            Afficher
            <NativeSelect name="filtre" defaultValue={filter} className="w-56">
              {Object.entries(FILTERS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            Filtrer
          </Button>
          <p className="ml-auto text-xs text-muted-foreground">{total} vidéo{total > 1 ? "s" : ""}</p>
        </form>
        {videos?.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {videos.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <a href={watchUrl(v.youtube_id)} target="_blank" rel="noopener noreferrer nofollow" className="font-medium hover:underline">
                    {v.title}
                  </a>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{v.channel_title || "Chaîne inconnue"}</span>
                    <span aria-hidden>·</span>
                    <span>{formatDate(v.published_at)}</span>
                    <span aria-hidden>·</span>
                    <span>{SOURCE_LABEL[v.source]}</span>
                    {v.is_founder && (
                      <Badge variant="outline" className="border-gold/40 text-gold-text">
                        Fondateur
                      </Badge>
                    )}
                    {v.status === "masquee" && <Badge variant="outline">Masquée</Badge>}
                    {!v.embeddable && <Badge variant="outline">Lecture sur YouTube uniquement</Badge>}
                  </p>
                </div>
                <VideoThemeSelect id={v.id} theme={v.theme} locked={v.theme_locked} />
                <ConfirmActionButton
                  action={setVideoStatusAction.bind(null, v.id, v.status === "visible" ? "masquee" : "visible")}
                  label={v.status === "visible" ? "Masquer" : "Afficher"}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune vidéo dans cette liste.</p>
        )}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={(p) => `/admin/videotheque?filtre=${filter}${p > 1 ? `&page=${p}` : ""}`} />
      </section>
    </div>
  );
}
