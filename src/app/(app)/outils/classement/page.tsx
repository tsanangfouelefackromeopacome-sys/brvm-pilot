import type { Metadata } from "next";
import { ListOrdered } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { StockRanking } from "@/components/tools/stock-ranking";
import { ToolShell } from "@/components/tools/tool-shell";
import { formatDate } from "@/lib/format";
import { getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";

export const metadata: Metadata = { title: "Classement des actions" };

export default async function RankingPage() {
  const [quotes, source] = await Promise.all([getLatestQuotes(), getMarketSourceStatus()]);
  const isDemo = quotes.some((q) => q.isDemo);
  const lastDate = quotes.reduce<string | null>((max, q) => (q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max), null);

  return (
    <ToolShell slug="classement">
      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {quotes.length === 0 ? (
        <EmptyState icon={ListOrdered} title="Aucun cours disponible" description="Les cours officiels n'ont pas encore été importés." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {isDemo ? "Indicateurs de démonstration (fictifs)" : "Indicateurs publiés dans le Bulletin Officiel de la Cote"} du{" "}
            <strong className="text-foreground">{formatDate(lastDate)}</strong>. Un classement aide à repérer des
            sociétés à étudier : ce n&apos;est ni une recommandation d&apos;achat ni une recommandation de vente.
          </p>
          <StockRanking
            quotes={quotes.map((q) => ({
              symbol: q.symbol,
              companyName: q.companyName,
              sector: q.sector,
              priceDate: q.priceDate,
              close: q.close,
              changePct: q.changePct,
              ytdChangePct: q.ytdChangePct,
              per: q.per,
              netYield: q.netYield,
              lastDividendNet: q.lastDividendNet,
              lastDividendDate: q.lastDividendDate,
              tradedValue: q.tradedValue,
              suspended: q.suspended,
            }))}
          />
        </>
      )}
    </ToolShell>
  );
}
