import { ArrowRight, BookOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatFCFA } from "@/lib/format";

export function EbookTeaser({ price, compareAt }: { price: number | null; compareAt: number | null }) {
  return (
    <section className="overflow-x-clip border-t bg-surface py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -inset-8 rounded-full bg-gold/10 blur-3xl" aria-hidden />
          <Image
            src="/images/ebook-mockup.jpg"
            alt="Couverture de l'ebook « La BRVM pour les Nuls » sur livre et tablette"
            width={1200}
            height={1200}
            className="relative rounded-2xl border shadow-2xl"
            sizes="(max-width: 1024px) 90vw, 448px"
          />
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Le guide pour bien démarrer</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">La BRVM pour les Nuls</h2>
          <p className="mt-4 text-muted-foreground">
            Le guide simple et pratique pour comprendre la BRVM, éviter les erreurs des débutants et structurer son
            apprentissage avant son premier investissement.
          </p>
          {price != null && (
            <p className="mt-6 flex items-baseline gap-3">
              <span className="tabular text-3xl font-semibold text-gold-text">{formatFCFA(price)}</span>
              {compareAt != null && compareAt > price && (
                <span className="tabular text-sm text-muted-foreground line-through">{formatFCFA(compareAt)}</span>
              )}
            </p>
          )}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/ebook" className={buttonVariants({ size: "lg", className: "h-11 px-5" })}>
              <BookOpen /> Découvrir l&apos;ebook <ArrowRight />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
