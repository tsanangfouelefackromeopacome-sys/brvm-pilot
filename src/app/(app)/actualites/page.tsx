import type { Metadata } from "next";
import { Newspaper } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Pagination } from "@/components/common/pagination";
import { NewsCard } from "@/components/news/news-card";
import { requireUser } from "@/lib/auth/session";
import { NEWS_CATEGORIES, NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { cn } from "@/lib/utils";
import { getFavoriteIds } from "@/server/queries/content";
import { NEWS_PAGE_SIZE, getNewsPage } from "@/server/queries/news";

export const metadata: Metadata = { title: "Actualités" };

type SP = Promise<{ categorie?: string; page?: string }>;

export default async function ActualitesPage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const category = sp.categorie && NEWS_CATEGORY_LABEL[sp.categorie] ? sp.categorie : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const [{ articles, total }, favs] = await Promise.all([getNewsPage({ category, page }), getFavoriteIds("news_article")]);
  const pages = Math.max(1, Math.ceil(total / NEWS_PAGE_SIZE));

  const href = (p: number, cat = category) => {
    const params = new URLSearchParams();
    if (cat) params.set("categorie", cat);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/actualites${qs ? `?${qs}` : ""}`;
  };
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="S'informer"
        title="Actualités"
        description="Des résumés rédigés par l'équipe BRVM PILOT, toujours accompagnés d'un lien vers la source originale."
      />

      <nav aria-label="Catégories d'actualités" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href={href(1, undefined)} className={chip(!category)} aria-current={!category ? "page" : undefined}>
          Toutes
        </Link>
        {NEWS_CATEGORIES.map((c) => (
          <Link key={c.code} href={href(1, c.code)} className={chip(category === c.code)} aria-current={category === c.code ? "page" : undefined}>
            {c.label}
          </Link>
        ))}
      </nav>

      {articles.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title="Aucune actualité"
          description={category ? "Aucune actualité publiée dans cette catégorie pour le moment." : "Aucune actualité publiée pour le moment."}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {articles.map((a) => (
            <NewsCard key={a.id} article={a} isFavorite={favs.has(a.id)} />
          ))}
        </div>
      )}

      <Pagination page={page} pages={pages} href={(p) => href(p)} />

      <p className="text-xs leading-relaxed text-muted-foreground">
        BRVM PILOT ne republie pas d&apos;articles : chaque actualité est un résumé original rédigé par l&apos;équipe, avec un lien vers
        l&apos;article de la source. Les flux automatiques ne sont utilisés que lorsque leur réutilisation est autorisée, et chaque
        article importé est relu avant publication.
      </p>
    </div>
  );
}
