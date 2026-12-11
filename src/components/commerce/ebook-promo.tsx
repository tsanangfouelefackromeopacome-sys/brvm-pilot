import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Encart de promotion contextuelle de l'ebook (renvoie vers la page de vente interne). */
export function EbookPromo({ price, context, className }: { price?: number | null; context: string; className?: string }) {
  return (
    <Link
      href={`/ebook?source=${encodeURIComponent(context)}`}
      className={cn("group flex items-center gap-4 rounded-xl border border-gold/30 bg-gradient-to-br from-gold-soft to-transparent p-4 transition-colors hover:border-gold/60", className)}
    >
      <Image src="/images/ebook-couverture.jpg" alt="" width={64} height={90} className="h-[90px] w-16 shrink-0 rounded-md border object-cover shadow-lg" />
      <span className="min-w-0">
        <span className="block text-[11px] font-medium tracking-[0.14em] text-gold-text uppercase">Pour aller plus loin</span>
        <span className="mt-1 block text-sm font-semibold">La BRVM pour les Nuls</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">Le guide pratique pour comprendre la BRVM et préparer son premier investissement.</span>
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-gold-text">
          {price != null ? `Découvrir · ${formatFCFA(price)}` : "Découvrir l'ebook"} <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </span>
    </Link>
  );
}
