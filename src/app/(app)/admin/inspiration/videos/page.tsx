import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { VideoEditorDialog } from "@/components/admin/video-editor";
import { Badge } from "@/components/ui/badge";
import { videoPlatformLabel } from "@/lib/content/videos";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteVideoAction, setVideoActiveAction } from "@/server/actions/admin/cms";

export const metadata: Metadata = { title: "Vidéos · Administration" };

function thirtyDaysAgo() {
  return new Date(Date.now() - 30 * 86_400_000).toISOString();
}

export default async function AdminVideosPage() {
  const supabase = await createClient();
  const [{ data: videos }, { data: clicks }] = await Promise.all([
    supabase.from("social_videos").select("id, platform, url, title, published_on, is_active").order("published_on", { ascending: false }).order("created_at", { ascending: false }).limit(300),
    supabase.from("app_events").select("entity_id").eq("event_type", "clic_video").gte("created_at", thirtyDaysAgo()).limit(10000),
  ]);
  const clicksById = new Map<string, number>();
  for (const c of clicks ?? []) if (c.entity_id) clicksById.set(c.entity_id, (clicksById.get(c.entity_id) ?? 0) + 1);
  const latestActive = videos?.find((v) => v.is_active)?.id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Collez ici le lien de chaque nouvelle vidéo publiée sur vos réseaux. Un bouton « Voir la vidéo » apparaît sous la citation du jour, les conseils et
          dans la notification du matin : la vidéo choisie pour le contenu, sinon la plus récente.
        </p>
        <VideoEditorDialog />
      </div>
      {videos?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {videos.map((v) => (
            <li key={v.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="outline" className={v.is_active ? "border-positive/40 text-positive" : ""}>
                    {v.is_active ? "Proposée" : "Masquée"}
                  </Badge>
                  <span>{videoPlatformLabel(v.platform)}</span>
                  <span>· {formatDate(v.published_on)}</span>
                  {v.id === latestActive && <span className="text-gold-text">· proposée par défaut</span>}
                </div>
                <p className="mt-1.5 text-sm font-medium">{v.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                  <span>
                    {clicksById.get(v.id) ?? 0} clic{(clicksById.get(v.id) ?? 0) > 1 ? "s" : ""} sur 30 jours
                  </span>
                  <a href={v.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-gold-text hover:underline">
                    <span className="truncate">Ouvrir</span> <ExternalLink className="size-3 shrink-0" aria-hidden />
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <VideoEditorDialog video={v} />
                <ConfirmActionButton action={setVideoActiveAction.bind(null, v.id, !v.is_active)} label={v.is_active ? "Masquer" : "Proposer"} />
                <ConfirmActionButton
                  action={deleteVideoAction.bind(null, v.id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer cette vidéo ?"
                  confirmText="Les citations et publications qui la proposaient afficheront la vidéo la plus récente."
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Aucune vidéo pour le moment. Ajoutez le lien de votre dernière vidéo TikTok ou YouTube pour qu'elle soit proposée aux membres.
        </p>
      )}
    </div>
  );
}
