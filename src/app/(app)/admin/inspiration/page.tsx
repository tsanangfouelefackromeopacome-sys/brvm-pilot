import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { AiSuggestForm } from "@/components/admin/ai-suggest-form";
import { PostEditorDialog } from "@/components/admin/post-editor";
import { StatusBadge } from "@/components/admin/status-badge";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAiProvider } from "@/lib/ai/provider";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deletePostAction, setPostStatusAction } from "@/server/actions/admin/cms";
import { getVideoOptions } from "@/server/queries/content";

export const metadata: Metadata = { title: "Publications · Administration" };

const PAGE_SIZE = 20;
const STATUSES = ["brouillon", "programme", "publie", "depublie"];

export default async function AdminPostsPage({ searchParams }: { searchParams: Promise<{ statut?: string; categorie?: string; ia?: string; page?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: categories }, videos] = await Promise.all([
    supabase.from("inspiration_categories").select("id, code, name").order("position"),
    getVideoOptions(),
  ]);
  const status = sp.statut && STATUSES.includes(sp.statut) ? sp.statut : null;
  const category = categories?.find((c) => c.code === sp.categorie) ?? null;
  const aiOnly = sp.ia === "1";
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? "1", 10) || 1));

  let query = supabase
    .from("inspiration_posts")
    .select("id, category_id, title, body, author_name, author_verified, source_label, source_url, image_url, publish_date, status, ai_generated, validated_by, video_id", { count: "exact" })
    .order("publish_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (category) query = query.eq("category_id", category.id);
  if (aiOnly) query = query.eq("ai_generated", true).is("validated_by", null);
  const { data: posts, count } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const catName = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const cats = (categories ?? []).map((c) => ({ id: c.id, name: c.name }));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (status) u.set("statut", status);
    if (category) u.set("categorie", category.code);
    if (aiOnly) u.set("ia", "1");
    u.set("page", String(p));
    return `/admin/inspiration?${u}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            Statut
            <NativeSelect name="statut" defaultValue={status ?? ""} className="w-40">
              <option value="">Tous</option>
              <option value="brouillon">Brouillons</option>
              <option value="programme">Programmés</option>
              <option value="publie">Publiés</option>
              <option value="depublie">Dépubliés</option>
            </NativeSelect>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Catégorie
            <NativeSelect name="categorie" defaultValue={category?.code ?? ""} className="w-52">
              <option value="">Toutes</option>
              {categories?.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex h-10 items-center gap-2 text-sm">
            <input type="checkbox" name="ia" value="1" defaultChecked={aiOnly} className="size-4 accent-gold" /> Suggestions IA à valider
          </label>
          <Button type="submit" variant="outline" className="h-10">
            Filtrer
          </Button>
        </form>
        <PostEditorDialog categories={cats} videos={videos} />
      </div>

      {getAiProvider() ? (
        <AiSuggestForm categories={cats} />
      ) : (
        <p className="text-xs text-muted-foreground">Suggestions IA : disponibles dès qu'un fournisseur d'IA est configuré (voir docs/INTEGRATIONS.md).</p>
      )}

      <p className="text-xs text-muted-foreground">
        {count ?? 0} publication{(count ?? 0) > 1 ? "s" : ""}
      </p>

      {posts?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {posts.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={p.status} />
                  {p.ai_generated && (
                    <Badge variant="outline" className="border-gold/40 text-gold-text">
                      <Sparkles className="size-3" aria-hidden /> {p.validated_by ? "IA · validée" : "IA · à valider"}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {catName.get(p.category_id)} · {formatDate(p.publish_date)}
                  </span>
                </div>
                <p className="mt-1.5 truncate font-medium">{p.title}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <PostEditorDialog categories={cats} videos={videos} post={p} />
                {p.status === "publie" || p.status === "programme" ? (
                  <ConfirmActionButton action={setPostStatusAction.bind(null, { id: p.id, status: "depublie" })} label="Dépublier" />
                ) : (
                  !(p.ai_generated && !p.validated_by) && <ConfirmActionButton action={setPostStatusAction.bind(null, { id: p.id, status: "publie" })} label="Publier" />
                )}
                <ConfirmActionButton
                  action={deletePostAction.bind(null, p.id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer cette publication ?"
                  confirmText={`« ${p.title} » sera définitivement supprimée.`}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune publication ne correspond à ces filtres.</p>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={qs(page - 1)} className="text-gold-text hover:underline">← Précédent</Link> : <span />}
          <span className="text-muted-foreground tabular-nums">
            Page {page}/{pages}
          </span>
          {page < pages ? <Link href={qs(page + 1)} className="text-gold-text hover:underline">Suivant →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
