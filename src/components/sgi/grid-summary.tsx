import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { MARKET_FEES } from "@/lib/finance/fees";
import type { OfficialTariff } from "@/lib/finance/sgi-grid";
import { cn } from "@/lib/utils";

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} %`;

/**
 * Résumé de la grille publiée d'une SGI : les frais qu'un particulier paie réellement (courtage,
 * cession sur dossier, garde des titres, tenue de compte), la source et le lien vers la grille complète.
 */
export function GridSummary({
  actorId,
  shortName,
  tariff,
  newTab = false,
  showTitle = true,
  className,
}: {
  actorId: string;
  shortName: string;
  tariff: OfficialTariff;
  /** Ouvrir la grille complète dans un nouvel onglet (depuis un formulaire en cours de saisie) */
  newTab?: boolean;
  showTitle?: boolean;
  className?: string;
}) {
  const h = tariff.highlights;
  const s = tariff.schedule;
  const courtage = h?.courtage ?? (s.buyPct === s.sellPct ? pct(s.buyPct) : `${pct(s.buyPct)} à l'achat, ${pct(s.sellPct)} à la vente`);
  const rows: [string, string | null | undefined][] = [
    ["Achat ou vente en bourse", courtage],
    ["Cession sur dossier", h?.dossier],
    ["Garde des titres", h?.conservation],
    ["Tenue de compte", h?.tenueCompte],
  ];
  const notes = [
    tariff.isMax ? "Taux maximum homologués : votre SGI peut vous appliquer moins." : null,
    tariff.exclTax ? "Montants hors taxes." : null,
    s.marketFeesIncluded ? null : `S'ajoutent les commissions BRVM (${pct(MARKET_FEES.brvmPct)}) et DC/BR (${pct(MARKET_FEES.dcbrPct)}).`,
  ].filter(Boolean);
  const href = `/outils/frais-sgi/${actorId}`;

  return (
    <div className={cn("space-y-2 text-xs", className)}>
      {showTitle && (
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
          <FileText className="size-3.5 self-center text-gold-text" aria-hidden />
          <span className="font-medium text-foreground">Grille tarifaire de {shortName}</span>
          {tariff.sourceShort && <span className="text-xs text-muted-foreground">· {tariff.sourceShort}</span>}
        </p>
      )}
      <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[10rem_1fr]">
        {rows
          .filter(([, v]) => v)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-foreground">{value}</dd>
            </div>
          ))}
      </dl>
      {notes.length > 0 && <p className="text-muted-foreground">{notes.join(" ")}</p>}
      <p>
        {newTab ? (
          <a href={href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium text-gold-text underline underline-offset-2">
            Voir la grille complète <ExternalLink className="size-3" aria-hidden />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        ) : (
          <Link href={href} className="font-medium text-gold-text underline underline-offset-2">
            Voir la grille complète
          </Link>
        )}
      </p>
    </div>
  );
}
