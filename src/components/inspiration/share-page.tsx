import Link from "next/link";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

/** Mise en page des pages publiques de partage (citation, publication). */
export function SharePage({
  eyebrow,
  children,
  footer,
  tagline = "Chaque jour, une citation, un conseil et une leçon pour investir à la BRVM avec méthode.",
  wide = false,
}: {
  eyebrow: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  tagline?: string;
  /** Contenu plus large (image et texte côte à côte) */
  wide?: boolean;
}) {
  return (
    <section className="relative overflow-hidden px-4 py-16 sm:py-24">
      <div className="hero-glow absolute inset-0" aria-hidden />
      <div className={cn("relative mx-auto", wide ? "max-w-5xl" : "max-w-2xl")}>
        <div className="rounded-3xl border bg-card/80 p-6 shadow-2xl backdrop-blur sm:p-10">
          <div className="flex items-center gap-3">
            <LogoMark className="size-7" />
            <p className="text-xs font-medium tracking-[0.18em] text-gold-text uppercase">{eyebrow}</p>
          </div>
          <div className="mt-6">{children}</div>
          {footer}
        </div>
        <div className="mt-8 text-center">
          <p className="text-sm text-muted-foreground">{tagline}</p>
          <div className="mt-4 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/inscription" className={buttonVariants({ size: "lg" })}>
              Créer mon compte gratuit
            </Link>
            <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Découvrir BRVM PILOT
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
