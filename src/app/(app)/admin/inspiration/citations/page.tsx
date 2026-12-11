import type { Metadata } from "next";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { QuoteEditorDialog } from "@/components/admin/quote-editor";
import { Badge } from "@/components/ui/badge";
import { displayAuthor, QUOTE_CATEGORY_LABEL } from "@/lib/content/constants";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteQuoteAction } from "@/server/actions/admin/cms";
import { getVideoOptions } from "@/server/queries/content";

export const metadata: Metadata = { title: "Citations · Administration" };

export default async function AdminQuotesPage() {
  const supabase = await createClient();
  const [{ data: quotes }, videos] = await Promise.all([
    supabase
      .from("quotes")
      .select("id, text, author_name, author_verified, source_label, source_url, category, scheduled_for, is_published, video_id")
      .order("scheduled_for", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(300),
    getVideoOptions(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Les citations sans attribution vérifiée sont affichées sans nom d'auteur. {quotes?.length ?? 0} citation{(quotes?.length ?? 0) > 1 ? "s" : ""}.
        </p>
        <QuoteEditorDialog videos={videos} />
      </div>
      {quotes?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {quotes.map((q) => {
            const author = displayAuthor(q);
            return (
              <li key={q.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge variant="outline" className={q.is_published ? "border-positive/40 text-positive" : ""}>
                      {q.is_published ? "Publiée" : "Masquée"}
                    </Badge>
                    <span>{QUOTE_CATEGORY_LABEL[q.category] ?? q.category}</span>
                    {q.scheduled_for && <span>· citation du jour le {formatDate(q.scheduled_for)}</span>}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm">« {q.text} »</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">— {author ?? "Sans attribution"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <QuoteEditorDialog quote={q} videos={videos} />
                  <ConfirmActionButton action={deleteQuoteAction.bind(null, q.id)} label="Supprimer" destructive confirmTitle="Supprimer cette citation ?" confirmText="Elle disparaîtra de BRVM Inspiration et des favoris." />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune citation pour le moment.</p>
      )}
    </div>
  );
}
