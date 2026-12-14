import type { Metadata } from "next";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Stars } from "@/components/news/star-rating";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { REVIEW_STATUS_LABEL } from "@/lib/news/actors";
import { createClient } from "@/lib/supabase/server";
import { deleteActorReviewAdminAction, moderateActorReviewAction } from "@/server/actions/admin/actor-reviews";

export const metadata: Metadata = { title: "Avis · Administration" };

const PAGE_SIZE = 20;
const FILTERS: Record<string, string> = {
  en_attente: "Commentaires à relire",
  publie: "Publiés",
  rejete: "Rejetés",
  notes: "Notes sans commentaire",
  tous: "Tous",
};

/** Modération des avis laissés par les membres sur les acteurs agréés (SGI, SGO…). */
export default async function AdminAvisPage({ searchParams }: { searchParams: Promise<{ statut?: string; page?: string }> }) {
  const sp = await searchParams;
  const filter = sp.statut && FILTERS[sp.statut] ? sp.statut : "en_attente";
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const supabase = await createClient();
  let q = supabase
    .from("actor_reviews")
    .select("actor_id, user_id, rating, comment, status, updated_at, moderated_at, market_actors(name, type_label), profiles!actor_reviews_user_id_fkey(email, full_name)", {
      count: "exact",
    })
    .order("updated_at", { ascending: filter === "en_attente" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (filter === "notes") q = q.is("comment", null);
  else if (filter !== "tous") q = q.eq("status", filter).not("comment", "is", null);
  const { data: reviews, count } = await q;
  const total = count ?? 0;
  const href = (p: number) => `/admin/avis?statut=${filter}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Les étoiles comptent dès qu&apos;un membre les donne. Un commentaire n&apos;est montré aux autres membres qu&apos;après publication
        ici ; il repasse en relecture si son auteur le modifie. Rejeter un avis le retire aussi de la moyenne. Les membres ne voient jamais
        qui a écrit un avis.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          Afficher
          <NativeSelect name="statut" defaultValue={filter} className="w-56">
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
      </form>

      <p className="text-xs text-muted-foreground">
        {total} avis
      </p>

      {reviews?.length ? (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={`${r.actor_id}-${r.user_id}`} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className={r.status === "en_attente" && r.comment ? "border-gold/40 text-gold-text" : undefined}>
                  {r.comment ? REVIEW_STATUS_LABEL[r.status] : r.status === "rejete" ? "Note rejetée" : "Note seule"}
                </Badge>
                <Stars value={r.rating} />
                <span>{r.rating}/5</span>
                <span aria-hidden>·</span>
                <time dateTime={r.updated_at}>{formatDateTime(r.updated_at)}</time>
              </div>
              <p className="mt-2 text-sm font-medium">
                {r.market_actors?.name ?? "Acteur"}{" "}
                <span className="font-normal text-muted-foreground">· {r.market_actors?.type_label}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Par {r.profiles?.full_name || "un membre"} &lt;{r.profiles?.email}&gt;
              </p>
              {r.comment && <p className="mt-2 text-sm whitespace-pre-line">{r.comment}</p>}
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                {r.comment && r.status !== "publie" && <ConfirmActionButton action={moderateActorReviewAction.bind(null, r.actor_id, r.user_id, "publie")} label="Publier" />}
                {r.status !== "rejete" && <ConfirmActionButton action={moderateActorReviewAction.bind(null, r.actor_id, r.user_id, "rejete")} label="Rejeter" />}
                {r.status !== "en_attente" && (
                  <ConfirmActionButton action={moderateActorReviewAction.bind(null, r.actor_id, r.user_id, "en_attente")} label="Remettre en relecture" />
                )}
                <ConfirmActionButton
                  action={deleteActorReviewAdminAction.bind(null, r.actor_id, r.user_id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer cet avis ?"
                  confirmText="La note et le commentaire de ce membre seront définitivement supprimés."
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun avis dans cette liste.</p>
      )}

      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
    </div>
  );
}
