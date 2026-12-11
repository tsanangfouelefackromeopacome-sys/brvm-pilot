import { formatDateLong } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Mise en page commune des pages légales. */
export function LegalPage({ title, intro, updatedAt, children }: { title: string; intro?: React.ReactNode; updatedAt?: string; children: React.ReactNode }) {
  return (
    <article className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
        {intro && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{intro}</p>}
        {updatedAt && <p className="mt-2 text-xs text-muted-foreground">Dernière mise à jour : {formatDateLong(updatedAt)}</p>}
      </header>
      {children}
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

/** Valeur issue de la configuration, ou mention explicite « à compléter ». */
export function LegalValue({ value, className }: { value: string | null; className?: string }) {
  if (value) return <span className={cn("text-foreground", className)}>{value}</span>;
  return (
    <span className={cn("rounded bg-gold-soft px-1.5 py-0.5 text-xs font-medium text-gold-text", className)}>
      À compléter par l&apos;éditeur avant la mise en ligne
    </span>
  );
}
