import type { Metadata } from "next";
import { Archive, Search } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { NativeSelect } from "@/components/forms/native-select";
import { PostCard } from "@/components/inspiration/post-card";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ARCHIVE_PAGE_SIZE, getFavoriteIds, getInspirationArchive, getInspirationCategories } from "@/server/queries/content";

export const metadata: Metadata = { title: "Archives Inspiration" };

type SP = Promise<{ categorie?: string; q?: string; page?: string }>;

export default async function ArchivesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const categories = await getInspirationCategories();
  const category = categories.find((c) => c.code === sp.categorie)?.code;
  const search = (sp.q ?? "").slice(0, 60);
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const [{ posts, total }, favs] = await Promise.all([getInspirationArchive({ category, search, page }), getFavoriteIds("inspiration_post")]);
  const pages = Math.max(1, Math.ceil(total / ARCHIVE_PAGE_SIZE));
  const href = (p: number) => {
    const params = new URLSearchParams();
    if (category) params.set("categorie", category);
    if (search) params.set("q", search);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/inspiration/archives${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <form className="flex flex-col gap-3 sm:flex-row" action="/inspiration/archives">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" type="search" defaultValue={search} placeholder="Rechercher dans les publications" aria-label="Rechercher" className="h-10 pl-9" />
        </div>
        <div className="sm:w-64">
          <NativeSelect name="categorie" defaultValue={category ?? ""} aria-label="Catégorie">
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <button type="submit" className={buttonVariants({ size: "lg", className: "h-10" })}>
          Filtrer
        </button>
      </form>

      <p className="text-xs text-muted-foreground">{total} publication(s)</p>
      {posts.length === 0 ? (
        <EmptyState icon={Archive} title="Aucune publication" description="Aucune publication ne correspond à ces critères." />
      ) : (
        <>
          <h2 className="sr-only">Publications</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} isFavorite={favs.has(p.id)} />
            ))}
          </div>
        </>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-center gap-2" aria-label="Pagination">
          {page > 1 && (
            <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Précédent
            </Link>
          )}
          <span className="text-sm text-muted-foreground">
            Page {page} / {pages}
          </span>
          {page < pages && (
            <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Suivant
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
