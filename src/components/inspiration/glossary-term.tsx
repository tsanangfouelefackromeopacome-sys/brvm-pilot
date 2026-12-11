import { BookOpen, Landmark, Lightbulb } from "lucide-react";

export interface GlossaryTermData {
  id: string;
  term: string;
  slug: string;
  simple_definition: string;
  detailed_explanation: string;
  example: string;
  brvm_application: string;
  related_terms: string[];
  show_ebook_promo: boolean;
}

/** Contenu détaillé d'un terme du lexique (définition, explication, exemple, application BRVM). */
export function GlossaryTermBody({ term }: { term: GlossaryTermData }) {
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <p className="text-[15px] font-medium">{term.simple_definition}</p>
      {term.detailed_explanation && (
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <BookOpen className="size-3.5" aria-hidden /> En détail
          </p>
          <p className="mt-1 text-muted-foreground">{term.detailed_explanation}</p>
        </div>
      )}
      {term.example && (
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <Lightbulb className="size-3.5" aria-hidden /> Exemple
          </p>
          <p className="mt-1">{term.example}</p>
        </div>
      )}
      {term.brvm_application && (
        <div className="rounded-lg border border-gold/30 bg-gold-soft/50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-gold-text uppercase">
            <Landmark className="size-3.5" aria-hidden /> À la BRVM
          </p>
          <p className="mt-1">{term.brvm_application}</p>
        </div>
      )}
    </div>
  );
}
