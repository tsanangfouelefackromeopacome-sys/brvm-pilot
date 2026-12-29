import { Bot, GraduationCap, Layers, PieChart, Scale, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/common/section-card";
import { buttonVariants } from "@/components/ui/button";
import type { HealthFacts, IndexComparison } from "@/lib/finance/health";
import { formatDate, formatFCFA, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Pourcentage à une décimale au plus (« 56,6 % », « 100 % »). */
export function pct1(n: number, signed = false) {
  return `${signed && n > 0 ? "+" : ""}${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0%`;
}

type Kind = "concentration" | "diversification" | "secteur";
const ICONS = { concentration: PieChart, diversification: Layers, secteur: Scale };

/** Constats, partagés entre l'affichage et la question posée à l'assistant. */
export function healthSentences(f: HealthFacts): { kind: Kind; text: string }[] {
  const out: { kind: Kind; text: string }[] = [];
  const push = (kind: Kind, text: string) => out.push({ kind, text });
  if (f.top) {
    push(
      "concentration",
      f.lines === 1
        ? `${f.top.symbol} (${f.top.name}) représente 100 % de la valeur du portefeuille : c'est votre seule ligne.`
        : `${f.top.symbol} (${f.top.name}) représente ${pct1(f.top.pct)} de la valeur du portefeuille.`,
    );
  }
  if (f.top3Pct != null) push("concentration", `Vos 3 premières lignes en représentent ${pct1(f.top3Pct)}.`);
  push(
    "diversification",
    `${plural(f.lines, "société", "sociétés")}, dans ${plural(f.sectors, "secteur", "secteurs")} sur les ${f.sectorsListed} de la cote et ${plural(f.countries, "pays", "pays")} sur les ${f.countriesListed} représentés.`,
  );
  if (f.topSector && f.sectors > 1) push("secteur", `Le secteur « ${f.topSector.name} » pèse ${pct1(f.topSector.pct)} du portefeuille.`);
  if (f.topSector && f.sectors === 1) push("secteur", `Toutes vos lignes appartiennent au secteur « ${f.topSector.name} ».`);
  return out;
}

export function comparisonSentence(c: IndexComparison): string | null {
  if (c.status !== "ok") return null;
  const gap = Math.round((c.portfolioGainPct - c.indexGainPct) * 10) / 10;
  if (Math.abs(gap) < 0.1) return "Sur cette période, votre portefeuille a fait autant que l'indice.";
  return `Sur cette période, votre portefeuille a fait ${gap > 0 ? "mieux" : "moins bien"} que l'indice de ${String(Math.abs(gap)).replace(".", ",")} point${Math.abs(gap) >= 2 ? "s" : ""}.`;
}

export function PortfolioHealth({
  facts,
  comparison,
  unpriced,
  isDemo,
  assistantHref,
}: {
  facts: HealthFacts;
  comparison: IndexComparison;
  unpriced: number;
  isDemo: boolean;
  assistantHref: string | null;
}) {
  const sentences = healthSentences(facts);
  return (
    <SectionCard title="Santé du portefeuille" description="Des constats chiffrés pour comprendre votre portefeuille. Une aide à la réflexion, jamais un conseil d'achat ou de vente.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-medium">Concentration et diversification</h3>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed">
            {sentences.map((s) => {
              const Icon = ICONS[s.kind];
              return (
                <li key={s.text} className="flex gap-2.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
                  <span>{s.text}</span>
                </li>
              );
            })}
            {unpriced > 0 && (
              <li className="flex gap-2.5 text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{plural(unpriced, "titre sans cours est compté", "titres sans cours sont comptés")} à son coût d&apos;achat.</span>
              </li>
            )}
          </ul>
        </div>

        <div className="rounded-lg border bg-muted/20 p-4">
          <h3 className="text-sm font-medium">Face au BRVM Composite{comparison.status !== "no-trades" ? ` depuis votre premier achat (${formatDate(comparison.since)})` : ""}</h3>
          {comparison.status === "ok" ? (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Votre portefeuille</dt>
                  <dd className={cn("tabular text-xl font-semibold", trendClass(comparison.portfolioGainPct))}>{pct1(comparison.portfolioGainPct, true)}</dd>
                  <dd className="tabular text-xs text-muted-foreground">{formatFCFA(comparison.portfolioGain, { signed: true })}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Mêmes montants dans l&apos;indice</dt>
                  <dd className={cn("tabular text-xl font-semibold", trendClass(comparison.indexGainPct))}>{pct1(comparison.indexGainPct, true)}</dd>
                  <dd className="tabular text-xs text-muted-foreground">{formatFCFA(comparison.indexGain, { signed: true })}</dd>
                </div>
              </dl>
              <p className="mt-3 text-sm">{comparisonSentence(comparison)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                L&apos;indice lui-même a varié de {pct1(comparison.indexChangePct, true)} entre le {formatDate(comparison.since)} et le {formatDate(comparison.until)}.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Méthode : chaque achat (frais compris) est placé fictivement dans l&apos;indice le même jour, chaque vente (frais déduits) en est retirée ; les deux ont donc reçu et rendu le même argent aux
                mêmes dates. Dividendes non compris des deux côtés. {comparison.approximate ? "Comparaison approchée : une vente a dépassé la valeur de la réplique. " : ""}
                {isDemo ? "Calculée avec les données fictives de démonstration. " : ""}Les performances passées ne préjugent pas des performances futures.
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {comparison.status === "no-trades"
                ? "La comparaison s'affichera après votre premier achat."
                : comparison.historyStart
                  ? `L'historique ${isDemo ? "de démonstration" : "officiel"} du BRVM Composite disponible dans l'application commence le ${formatDate(comparison.historyStart)} : il ne couvre pas encore votre premier achat du ${formatDate(comparison.since)}.`
                  : `L'historique ${isDemo ? "de démonstration" : "officiel"} du BRVM Composite n'est pas encore disponible dans l'application.`}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
        {assistantHref && (
          <Link href={assistantHref} className={buttonVariants({ variant: "outline" })}>
            <Bot className="size-4" aria-hidden /> Expliquer avec l&apos;assistant
          </Link>
        )}
        <Link href="/academie/construire-un-portefeuille/diversifier-intelligemment" className={buttonVariants({ variant: "ghost" })}>
          <GraduationCap className="size-4" aria-hidden /> Comprendre la diversification
        </Link>
      </div>
    </SectionCard>
  );
}
