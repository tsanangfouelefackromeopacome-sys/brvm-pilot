import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** Pagination par liens (fonctionne sans JavaScript). */
export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-center gap-2" aria-label="Pagination">
      {page > 1 && (
        <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Précédent
        </Link>
      )}
      <span className="text-sm text-muted-foreground tabular">
        Page {page} / {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Suivant
        </Link>
      )}
    </nav>
  );
}
