import type { Metadata } from "next";
import { ChartColumn } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { Trend } from "@/components/common/trend";
import { BreadthChart } from "@/components/tools/breadth-chart";
import { FormulaNote } from "@/components/tools/number-field";
import { ToolShell } from "@/components/tools/tool-shell";
import { formatDate, formatNumber } from "@/lib/format";
import { breadthRows, breadthSummary, VERDICT_LABEL, type BreadthVerdict } from "@/lib/tools/market-breadth";
import { cn } from "@/lib/utils";
import { getBreadthSessions } from "@/server/queries/tools";
import { ScrollRegion } from "@/components/ui/scroll-region";

export const metadata: Metadata = { title: "Largeur du marché" };

const VERDICT_CLASS: Record<BreadthVerdict, string> = {
  hausse_large: "bg-positive-soft text-positive",
  hausse_etroite: "bg-gold-soft text-gold-text",
  baisse_large: "bg-negative-soft text-negative",
  baisse_etroite: "bg-gold-soft text-gold-text",
  stable: "bg-muted text-muted-foreground",
  inconnu: "bg-muted text-muted-foreground",
};

export default async function MarketBreadthPage() {
  const { sessions } = await getBreadthSessions();
  const rows = breadthRows(sessions);
  const summary = breadthSummary(rows);
  const last = rows.at(-1);

  return (
    <ToolShell slug="largeur-du-marche">
      {!last ? (
        <EmptyState icon={ChartColumn} title="Aucune séance importée" description="Cet outil s'appuie sur les Bulletins Officiels de la Cote : il s'affichera dès le premier import." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {summary.sessions} séance{summary.sessions > 1 ? "s" : ""} officielle{summary.sessions > 1 ? "s" : ""}, du {formatDate(rows[0].date)} au {formatDate(last.date)}. Source :
            Bulletin Officiel de la Cote de la BRVM.
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label={`Dernière séance (${formatDate(last.date)})`}
              value={
                <span>
                  <span className="text-positive">{last.up}</span> · <span className="text-negative">{last.down}</span> · <span className="text-muted-foreground">{last.flat}</span>
                </span>
              }
              sub={<span className="text-xs text-muted-foreground">hausses · baisses · inchangées</span>}
            />
            <StatCard
              label="Verdict de la dernière séance"
              value={VERDICT_LABEL[last.verdict]}
              sub={
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  BRVM Composite <Trend value={last.indexChangePct} className="text-xs" />
                </span>
              }
            />
            <StatCard
              label="Hausses étroites sur la période"
              value={`${summary.narrowRises} sur ${summary.narrowRises + summary.broadRises}`}
              hint="Séances où l'indice a monté alors que les actions en baisse étaient aussi nombreuses ou plus nombreuses que celles en hausse."
              sub={<span className="text-xs text-muted-foreground">séances de hausse de l&apos;indice</span>}
            />
          </div>

          <SectionCard title="Hausses et baisses à chaque séance">
            <BreadthChart rows={rows} />
          </SectionCard>

          <SectionCard title="Détail par séance" contentClassName="p-0">
            <ScrollRegion label="Détail par séance, tableau défilant" className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left font-medium">Séance</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Hausses</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Baisses</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Inchangées</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Part des hausses</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">BRVM Composite</th>
                    <th scope="col" className="px-4 py-2 text-left font-medium">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...rows].reverse().map((r) => (
                    <tr key={r.date}>
                      <td className="px-4 py-2 whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="tabular px-3 py-2 text-right text-positive">{r.up}</td>
                      <td className="tabular px-3 py-2 text-right text-negative">{r.down}</td>
                      <td className="tabular px-3 py-2 text-right text-muted-foreground">{r.flat}</td>
                      <td className="tabular px-3 py-2 text-right">{r.advanceShare != null ? `${formatNumber(r.advanceShare)} %` : "—"}</td>
                      <td className="px-3 py-2 text-right">
                        <Trend value={r.indexChangePct} className="text-xs" showIcon={false} />
                      </td>
                      <td className="px-4 py-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", VERDICT_CLASS[r.verdict])}>{VERDICT_LABEL[r.verdict]}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollRegion>
          </SectionCard>
        </>
      )}

      <FormulaNote title="Comment lire cet outil">
        <p>
          Un indice peut monter grâce à quelques grandes sociétés pendant que la majorité des actions baisse. Compter les hausses et les baisses permet de savoir si un
          mouvement est <strong>large</strong> (partagé par la plupart des valeurs) ou <strong>étroit</strong> (porté par quelques-unes).
        </p>
        <p>
          <strong>Hausse large</strong> : l&apos;indice monte et les hausses sont plus nombreuses que les baisses. <strong>Hausse étroite</strong> : l&apos;indice monte alors que
          les baisses sont aussi nombreuses ou plus nombreuses. Même logique pour les baisses.
        </p>
        <p>
          <strong>Part des hausses</strong> = hausses ÷ (hausses + baisses), sans compter les valeurs inchangées. Les chiffres proviennent tels quels du Bulletin Officiel de la
          Cote de chaque séance.
        </p>
      </FormulaNote>
    </ToolShell>
  );
}
