import type { Metadata } from "next";
import { Image as ImageIcon } from "lucide-react";
import Link from "next/link";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { QuoteEditorDialog } from "@/components/admin/quote-editor";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { QUOTE_CATEGORY_LABEL } from "@/lib/content/constants";
import { quotePagePath } from "@/lib/content/founder";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteQuoteAction } from "@/server/actions/admin/cms";
import { getVideoOptions } from "@/server/queries/content";

export const metadata: Metadata = { title: "Citations · Administration" };

export default async function AdminQuotesPage() {
  const supabase = await createClient();
  const [{ data: quotes }, { count: reserve }, videos] = await Promise.all([
    supabase
      .from("quotes")
      .select("id, text, author_name, author_verified, source_label, source_url, category, scheduled_for, is_published, video_id, highlights, origin")
      // La réserve (citations prévues à l'avance, publiées une par jour) n'encombre pas la liste
      .or("origin.neq.banque,is_published.eq.true")
      .order("scheduled_for", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("quotes").select("id", { count: "exact", head: true }).eq("origin", "banque").eq("is_published", false).is("scheduled_for", null),
    getVideoOptions(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Vos citations portent votre signature ; celles d'un autre auteur ne sont signées qu'après vérification de la source. {quotes?.length ?? 0} citation{(quotes?.length ?? 0) > 1 ? "s" : ""}.
        </p>
        <QuoteEditorDialog videos={videos} />
      </div>
      <p className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Citation du jour automatique.</span> Chaque matin, l&apos;application publie une nouvelle citation signée de votre nom :
        une citation rédigée par l&apos;assistant IA quand sa clé est configurée, sinon la suivante de la réserve ({reserve ?? 0} citation{(reserve ?? 0) > 1 ? "s" : ""} originale
        {(reserve ?? 0) > 1 ? "s" : ""} en attente). Une citation que vous programmez à une date reste prioritaire. Relisez-les ici et modifiez ou masquez celles qui ne vous
        conviennent pas.
      </p>
      {quotes?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {quotes.map((q) => {
            return (
              <li key={q.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge variant="outline" className={q.is_published ? "border-positive/40 text-positive" : ""}>
                      {q.is_published ? "Publiée" : "Masquée"}
                    </Badge>
                    <span>{QUOTE_CATEGORY_LABEL[q.category] ?? q.category}</span>
                    {q.origin === "banque" && <span>· réserve automatique</span>}
                    {q.origin === "ia" && <span>· rédigée par l&apos;assistant IA</span>}
                    {q.scheduled_for && <span>· citation du jour le {formatDate(q.scheduled_for)}</span>}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm">« {q.text} »</p>
                  <QuoteSignature quote={q} size="sm" className="mt-1.5" emptyLabel="Sans attribution" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={quotePagePath(q.id)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <ImageIcon aria-hidden /> Image
                  </Link>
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
