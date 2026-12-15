import type { Metadata } from "next";
import { Building2, Newspaper, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Pagination } from "@/components/common/pagination";
import { NewsCard } from "@/components/news/news-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/session";
import { NEWS_CATEGORIES, NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { cn } from "@/lib/utils";
import { getFavoriteIds } from "@/server/queries/content";
import { NEWS_PAGE_SIZE, getNewsPage, searchTerms } from "@/server/queries/news";

export const metadata: Metadata = { title: "Actualités" };

type SP = Promise<{ categorie?: string; page?: string; q?: string; societe?: string }>;

export default async function ActualitesPage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const category = sp.categorie && NEWS_CATEGORY_LABEL[sp.categorie] ? sp.categorie : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const q = (sp.q ?? "").trim().slice(0, 100);
  const symbol = sp.societe && /^[A-Z0-9]{2,12}$/.test(sp.societe) ? sp.societe : undefined;
  const searching = Boolean(searchTerms(q));
  const [{ articles, total, company }, favs] = await Promise.all([getNewsPage({ category, page, q, symbol }), getFavoriteIds("news_article")]);
  const pages = Math.max(1, Math.ceil(total / NEWS_PAGE_SIZE));

  const href = (p: number, cat = category, query = q, sym = symbol) => {
    const params = new URLSearchParams();
    if (cat) params.set("categorie", cat);
    if (query) params.set("q", query);
    if (sym) params.set("societe", sym);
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
        description="Les publications officielles de la BRVM et de l'AMF-UMOA, collectées automatiquement chaque heure, et les résumés de l'équipe BRVM PILOT."
      />

      <form action="/actualites" method="get" role="search" className="flex gap-2">
        {category && <input type="hidden" name="categorie" value={category} />}
        {symbol && <input type="hidden" name="societe" value={symbol} />}
        <label htmlFor="recherche-actus" className="sr-only">
          Rechercher dans les actualités
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="recherche-actus"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={100}
            placeholder="Société, sujet, texte… (ex. : Sonatel dividende, OPCVM, instruction)"
            className="h-10 pl-9"
          />
        </div>
        <Button type="submit" className="h-10">
          Rechercher
        </Button>
      </form>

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

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/actualites/societes"
          className="flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Building2 className="mt-0.5 size-5 shrink-0 text-gold-text" aria-hidden />
          <span>
            <span className="block text-sm font-medium">Annuaire des sociétés cotées</span>
            <span className="block text-xs text-muted-foreground">Secteur, pays, coordonnées, dernières annonces officielles de chaque société.</span>
          </span>
        </Link>
        <Link
          href="/actualites/agrees"
          className="flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-gold-text" aria-hidden />
          <span>
            <span className="block text-sm font-medium">Acteurs agréés par l&apos;AMF-UMOA</span>
            <span className="block text-xs text-muted-foreground">Vérifiez qu&apos;une SGI ou une société de gestion est bien agréée avant d&apos;investir.</span>
          </span>
        </Link>
      </div>

      {symbol && (
        <p className="text-sm text-muted-foreground" role="status">
          Annonces de <span className="text-foreground">{company?.name ?? symbol}</span> ({symbol}) ·{" "}
          <Link href={`/marche/${symbol}`} className="text-gold-text underline underline-offset-2 hover:decoration-2">
            Voir la fiche
          </Link>{" "}
          ·{" "}
          <Link href={href(1, category, q, "")} className="text-gold-text underline underline-offset-2 hover:decoration-2">
            Toutes les sociétés
          </Link>
        </p>
      )}

      {searching && (
        <p className="text-sm text-muted-foreground" role="status">
          {total === 0 ? "Aucun résultat" : `${total} résultat${total > 1 ? "s" : ""}`} pour « <span className="text-foreground">{q}</span> »
          {category && ` dans ${NEWS_CATEGORY_LABEL[category]}`}.{" "}
          <Link href={href(1, category, "")} className="text-gold-text underline underline-offset-2 hover:decoration-2">
            Effacer la recherche
          </Link>
        </p>
      )}

      {articles.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title={searching ? "Aucun résultat" : "Aucune actualité"}
          description={
            searching
              ? "Essayez un autre mot (nom de la société, symbole, sujet) ou retirez le filtre de catégorie."
              : category
                ? "Aucune actualité publiée dans cette catégorie pour le moment."
                : "Aucune actualité publiée pour le moment."
          }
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
        Les publications officielles proviennent des sites gratuits de la BRVM (brvm.org) et de l&apos;AMF-UMOA (amf-umoa.org) : BRVM PILOT
        reprend uniquement le titre, la date, la société concernée et un court extrait, avec le lien vers le document original. Les autres
        actualités sont des résumés originaux rédigés par l&apos;équipe. Ces informations ne constituent pas un conseil en investissement.
      </p>
    </div>
  );
}
