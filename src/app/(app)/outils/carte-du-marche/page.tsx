import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { SectionCard } from "@/components/common/section-card";
import { MarketMap } from "@/components/tools/market-map";
import { ToolShell } from "@/components/tools/tool-shell";
import { formatDate } from "@/lib/format";
import { getLatestMarketSession, getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";

export const metadata: Metadata = { title: "Carte du marché" };

export default async function MarketMapPage() {
  const [quotes, source, session] = await Promise.all([getLatestQuotes(), getMarketSourceStatus(), getLatestMarketSession()]);
  const isDemo = quotes.some((q) => q.isDemo);
  const lastDate = quotes.reduce<string | null>((max, q) => (q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max), null);

  return (
    <ToolShell slug="carte-du-marche">
      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {quotes.length === 0 ? (
        <EmptyState icon={LayoutGrid} title="Aucun cours disponible" description="Les cours officiels n'ont pas encore été importés." />
      ) : (
        <SectionCard title={`${quotes.length} actions, regroupées par secteur`} description={
            isDemo
              ? "Variations de démonstration (fictives)"
              : session?.provisional && session.sessionDate === lastDate
                ? `Variations provisoires affichées sur brvm.org le ${formatDate(lastDate)}, en attendant le Bulletin Officiel de la Cote`
                : `Variations publiées dans le Bulletin Officiel de la Cote du ${formatDate(lastDate)}`
          }>
          <MarketMap
            quotes={quotes.map((q) => ({
              symbol: q.symbol,
              companyName: q.companyName,
              sector: q.sector,
              changePct: q.changePct,
              ytdChangePct: q.ytdChangePct,
              suspended: q.suspended,
            }))}
          />
        </SectionCard>
      )}
    </ToolShell>
  );
}
