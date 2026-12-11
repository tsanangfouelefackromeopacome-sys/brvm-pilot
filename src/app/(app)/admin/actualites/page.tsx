import type { Metadata } from "next";
import { ExternalLink, Rss } from "lucide-react";
import Link from "next/link";
import { NewsEditorDialog } from "@/components/admin/news-editor";
import { StatusBadge } from "@/components/admin/status-badge";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NEWS_CATEGORIES, NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { formatDateTime } from "@/lib/format";
import { deleteNewsAction, setNewsStatusAction } from "@/server/actions/admin/news";
import { ADMIN_NEWS_PAGE_SIZE, getAdminNews } from "@/server/queries/news";

export const metadata: Metadata = { title: "Actualités · Administration" };

const STATUSES = ["brouillon", "publie", "archive"];

export default async function AdminNewsPage({ searchParams }: { searchParams: Promise<{ statut?: string; categorie?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = sp.statut && STATUSES.includes(sp.statut) ? sp.statut : undefined;
  const category = sp.categorie && NEWS_CATEGORY_LABEL[sp.categorie] ? sp.categorie : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const { articles, total } = await getAdminNews({ status, category, page });
  const pages = Math.max(1, Math.ceil(total / ADMIN_NEWS_PAGE_SIZE));
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (status) u.set("statut", status);
    if (category) u.set("categorie", category);
    if (p > 1) u.set("page", String(p));
    const q = u.toString();
    return `/admin/actualites${q ? `?${q}` : ""}`;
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
              <option value="publie">Publiées</option>
              <option value="archive">Archivées</option>
            </NativeSelect>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Catégorie
            <NativeSelect name="categorie" defaultValue={category ?? ""} className="w-52">
              <option value="">Toutes</option>
              {NEWS_CATEGORIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            Filtrer
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/sources" className="inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted">
            <Rss className="size-4" aria-hidden /> Sources
          </Link>
          <NewsEditorDialog />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {total} actualité{total > 1 ? "s" : ""}. Les articles importés depuis un flux autorisé arrivent en brouillon : rédigez un résumé original avant de
        publier.
      </p>

      {articles.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {articles.map((a) => {
            const imported = a.data_sources?.provider === "rss_autorise";
            return (
              <li key={a.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={a.status} />
                    {imported && (
                      <Badge variant="outline" className="border-gold/40 text-gold-text">
                        <Rss className="size-3" aria-hidden /> Flux
                      </Badge>
                    )}
                    {a.is_demo && <Badge variant="outline">Exemple</Badge>}
                    <span className="text-xs text-muted-foreground">
                      {NEWS_CATEGORY_LABEL[a.category]} · {a.source_name} · {formatDateTime(a.published_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium">{a.title}</p>
                  {a.original_url && (
                    <a href={a.original_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs text-gold-text hover:underline">
                      <span className="truncate">{a.original_url}</span> <ExternalLink className="size-3 shrink-0" aria-hidden />
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!a.is_demo && (
                    <NewsEditorDialog
                      article={{
                        id: a.id,
                        category: a.category,
                        title: a.title,
                        source_name: a.source_name,
                        original_url: a.original_url,
                        summary: a.summary,
                        published_at: a.published_at,
                        status: a.status,
                        imported,
                      }}
                    />
                  )}
                  {a.status === "archive" ? (
                    <ConfirmActionButton action={setNewsStatusAction.bind(null, a.id, "brouillon")} label="Remettre en brouillon" />
                  ) : (
                    <ConfirmActionButton action={setNewsStatusAction.bind(null, a.id, "archive")} label="Archiver" />
                  )}
                  <ConfirmActionButton
                    action={deleteNewsAction.bind(null, a.id)}
                    label="Supprimer"
                    destructive
                    confirmTitle="Supprimer cette actualité ?"
                    confirmText={`« ${a.title} » sera définitivement supprimée.`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune actualité ne correspond à ces filtres.</p>
      )}

      <Pagination page={page} pages={pages} href={href} />
    </div>
  );
}
