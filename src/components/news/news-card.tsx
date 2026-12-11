import { ExternalLink } from "lucide-react";
import { DemoBadge } from "@/components/common/demo-notice";
import { ContentActions } from "@/components/inspiration/content-actions";
import { NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { formatDateLong } from "@/lib/format";

export interface NewsCardArticle {
  id: string;
  category: string;
  title: string;
  source_name: string;
  original_url: string | null;
  summary: string;
  published_at: string;
  is_demo: boolean;
}

/** Une actualité : résumé original + lien vers la source (jamais l'article complet). */
export function NewsCard({ article, isFavorite }: { article: NewsCardArticle; isFavorite: boolean }) {
  const shareText = `${article.title} — ${article.source_name}${article.original_url ? `\n${article.original_url}` : ""}`;
  return (
    <article className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-gold-text">{NEWS_CATEGORY_LABEL[article.category] ?? article.category}</span>
        <span aria-hidden>·</span>
        <time dateTime={article.published_at}>{formatDateLong(article.published_at)}</time>
        {article.is_demo && <DemoBadge label="Exemple" />}
      </div>
      <h2 className="mt-2 text-base leading-snug font-semibold text-balance">{article.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{article.summary}</p>
      <div className="mt-4 flex flex-col gap-3 border-t pt-3">
        <p className="text-xs text-muted-foreground">
          Source : <span className="text-foreground">{article.source_name}</span>
          {article.original_url && (
            <>
              {" · "}
              <a
                href={article.original_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-gold-text hover:underline"
              >
                Lire l&apos;article original <ExternalLink className="size-3" aria-hidden />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            </>
          )}
        </p>
        <ContentActions entityType="news_article" entityId={article.id} text={shareText} isFavorite={isFavorite} />
      </div>
    </article>
  );
}
