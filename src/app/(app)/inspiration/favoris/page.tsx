import type { Metadata } from "next";
import { Heart } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { SectionCard } from "@/components/common/section-card";
import { ContentActions } from "@/components/inspiration/content-actions";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { PostCard } from "@/components/inspiration/post-card";
import { NewsCard } from "@/components/news/news-card";
import { displayAuthor } from "@/lib/content/constants";
import { quotePagePath } from "@/lib/content/founder";
import { siteUrl } from "@/lib/site";
import { getFavoriteContents } from "@/server/queries/content";

export const metadata: Metadata = { title: "Mes favoris" };

export default async function FavoritesPage() {
  const { posts, quotes, terms, lessons, news } = await getFavoriteContents();
  if (!posts.length && !quotes.length && !terms.length && !lessons.length && !news.length) {
    return (
      <EmptyState
        icon={Heart}
        title="Aucun favori pour l'instant"
        description="Ajoutez des citations, conseils, termes du lexique, leçons ou actualités à vos favoris avec le bouton « Ajouter aux favoris » pour les retrouver ici."
      />
    );
  }
  return (
    <div className="space-y-6">
      {quotes.length > 0 && (
        <SectionCard title="Citations">
          <ul className="space-y-5">
            {quotes.map((q) => {
              const author = displayAuthor(q);
              return (
                <li key={q.id}>
                  <blockquote className="text-[15px] font-medium">
                    <Link href={quotePagePath(q.id)} className="hover:text-gold-text">
                      « {q.text} »
                    </Link>
                  </blockquote>
                  <QuoteSignature quote={q} size="sm" className="mt-2" />
                  <ContentActions className="mt-3" entityType="quote" entityId={q.id} text={`« ${q.text} »${author ? ` — ${author}` : ""}`} shareUrl={siteUrl(`/partage/citation/${q.id}`)} isFavorite />
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
      {posts.length > 0 && (
        <section aria-labelledby="favoris-publications" className="space-y-3">
          <h2 id="favoris-publications" className="sr-only">
            Publications
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} isFavorite />
            ))}
          </div>
        </section>
      )}
      {terms.length > 0 && (
        <SectionCard title="Termes du lexique">
          <ul className="divide-y">
            {terms.map((t) => (
              <li key={t.id} className="py-3">
                <Link href={`/inspiration/lexique#${t.slug}`} className="font-medium hover:text-gold-text">
                  {t.term}
                </Link>
                <p className="text-sm text-muted-foreground">{t.simple_definition}</p>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
      {lessons.length > 0 && (
        <SectionCard title="Leçons de l'Académie">
          <ul className="divide-y">
            {lessons.map((l) =>
              l.courses ? (
                <li key={l.id} className="py-3">
                  <Link href={`/academie/${l.courses.slug}/${l.slug}`} className="font-medium hover:text-gold-text">
                    {l.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {l.courses.title} · {l.duration_minutes} min
                  </p>
                </li>
              ) : null,
            )}
          </ul>
        </SectionCard>
      )}
      {news.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Actualités</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {news.map((n) => (
              <NewsCard key={n.id} article={n} isFavorite />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
