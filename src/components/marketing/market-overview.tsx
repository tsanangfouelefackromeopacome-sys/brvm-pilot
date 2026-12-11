import { DemoDataNotice } from "@/components/common/demo-notice";
import { Trend } from "@/components/common/trend";
import { BocSource } from "@/components/market/boc-source";
import { formatFCFA, formatNumber } from "@/lib/format";
import type { IndexSnapshot, MarketSession, Quote } from "@/lib/market/types";
import { SectionHeading } from "./section-heading";

export function MarketOverview({
  indices: allIndices,
  quotes,
  lastSyncAt,
  sourceName,
  session,
}: {
  indices: IndexSnapshot[];
  quotes: Quote[];
  lastSyncAt: string | null;
  sourceName?: string;
  session?: MarketSession | null;
}) {
  // Indices phares uniquement (Composite, 30, Prestige)
  const indices = allIndices.filter((i) => i.position <= 3);
  const priced = quotes.filter((q) => q.changePct != null);
  const movers = [...priced].sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!)).slice(0, 6);
  const isDemo = quotes.some((q) => q.isDemo) || indices.some((i) => i.isDemo);

  return (
    <section className="border-t bg-surface py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Aperçu du marché"
          title="Le marché d'un coup d'œil"
          description="Indices, plus fortes variations, volumes : BRVM PILOT met en forme l'information pour la rendre lisible."
        />
        {!isDemo && session ? (
          <div className="mx-auto mt-10 max-w-4xl rounded-xl border bg-card px-4 py-3">
            <BocSource session={session} />
          </div>
        ) : (
          <DemoDataNotice className="mx-auto mt-10 max-w-4xl" lastSyncAt={lastSyncAt} isDemo={isDemo} sourceName={sourceName} />
        )}
        <div className="mx-auto mt-6 grid max-w-4xl gap-3 sm:grid-cols-3">
          {indices.map((i) => (
            <div key={i.id} className="rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">{i.name}</p>
              <p className="tabular mt-1 text-xl font-semibold">{formatNumber(i.value, 2)}</p>
              <Trend value={i.changePct} className="text-xs" />
            </div>
          ))}
        </div>
        {movers.length > 0 ? (
          <div className="mx-auto mt-3 max-w-4xl overflow-hidden rounded-xl border bg-card">
            <table className="w-full text-sm">
              <caption className="sr-only">{isDemo ? "Plus fortes variations (données de démonstration)" : "Plus fortes variations de la dernière séance"}</caption>
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Titre</th>
                  <th className="px-4 py-2.5 text-right font-medium">Cours</th>
                  <th className="px-4 py-2.5 text-right font-medium">Variation</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {movers.map((q) => (
                  <tr key={q.securityId}>
                    <td className="px-4 py-3">
                      <span className="font-medium">{q.symbol}</span>
                      <span className="ml-2 hidden text-muted-foreground sm:inline">{q.companyName}</span>
                    </td>
                    <td className="tabular px-4 py-3 text-right">{formatFCFA(q.close)}</td>
                    <td className="px-4 py-3 text-right">
                      <Trend value={q.changePct} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-6 text-center text-sm text-muted-foreground">Aucune donnée de marché disponible pour le moment.</p>
        )}
      </div>
    </section>
  );
}
