import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { DemoBadge } from "@/components/common/demo-notice";
import { ContentActions } from "@/components/inspiration/content-actions";
import { NEWS_CATEGORY_LABEL, NEWS_DOC_TYPE_LABEL } from "@/lib/content/constants";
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
  /** Société ou institution à l'origine du document (publications officielles) */
  issuer?: string | null;
  doc_type?: string | null;
  document_url?: string | null;
  /** Symbole de la société rattachée (lien vers sa fiche) */
  companySymbol?: string | null;
}

const linkClass = "inline-flex items-center gap-1 text-gold-text hover:underline";

/** Une actualité : résumé ou court extrait officiel + lien vers la source (jamais l'article complet). */
export function NewsCard({ article, isFavorite }: { article: NewsCardArticle; isFavorite: boolean }) {
  const shareText = `${article.title} — ${article.source_name}${article.original_url ? `\n${article.original_url}` : ""}`;
  const docLabel = article.doc_type ? NEWS_DOC_TYPE_LABEL[article.doc_type] : null;
  const pageUrl = article.original_url && article.original_url !== article.document_url ? article.original_url : null;
  return (
    <article className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-gold-text">{NEWS_CATEGORY_LABEL[article.category] ?? article.category}</span>
        <span aria-hidden>·</span>
        <time dateTime={article.published_at}>{formatDateLong(article.published_at)}</time>
        {docLabel && (
          <>
            <span aria-hidden>·</span>
            <span>{docLabel}</span>
          </>
        )}
        {article.is_demo && <DemoBadge label="Exemple" />}
      </div>
      {article.issuer && article.issuer !== "AMF-UMOA" && article.issuer !== "BRVM" && (
        <p className="mt-2 text-xs font-medium tracking-wide text-foreground uppercase">
          {article.companySymbol ? (
            <Link href={`/marche/${article.companySymbol}`} className="hover:underline">
              {article.issuer} <span className="text-muted-foreground">· {article.companySymbol}</span>
            </Link>
          ) : (
            article.issuer
          )}
        </p>
      )}
      <h2 className="mt-1.5 text-base leading-snug font-semibold text-balance">{article.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{article.summary}</p>
      <div className="mt-4 flex flex-col gap-3 border-t pt-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            Source : <span className="text-foreground">{article.source_name}</span>
          </span>
          {article.document_url && (
            <a href={article.document_url} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
              <FileText className="size-3" aria-hidden /> Document officiel (PDF)
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          )}
          {(pageUrl ?? (!article.document_url ? article.original_url : null)) && (
            <a href={(pageUrl ?? article.original_url)!} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
              {article.doc_type ? "Voir sur le site officiel" : "Lire l'article original"} <ExternalLink className="size-3" aria-hidden />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          )}
        </p>
        <ContentActions entityType="news_article" entityId={article.id} text={shareText} isFavorite={isFavorite} />
      </div>
    </article>
  );
}
