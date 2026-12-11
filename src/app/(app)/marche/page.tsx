import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { Trend } from "@/components/common/trend";
import { PriceChart } from "@/components/charts/price-chart";
import { MarketTable } from "@/components/market/market-table";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getIndexHistory, getIndices, getLatestQuotes, getMarketSourceStatus, getWatchlist } from "@/server/queries/market";

export const metadata: Metadata = { title: "Marché BRVM" };

export default async function MarketPage() {
  const [quotes, indices, source, watchlist] = await Promise.all([getLatestQuotes(), getIndices(), getMarketSourceStatus(), getWatchlist()]);
  const composite = indices[0];
  const compositeHistory = composite ? await getIndexHistory(composite.id, 190) : [];
  const isDemo = quotes.some((q) => q.isDemo) || Boolean(source?.isDemo);
  const lastPriceDate = quotes.reduce<string | null>((max, q) => (q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max), null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marché BRVM"
        description="Cours de clôture, variations et volumes des sociétés cotées à la Bourse Régionale des Valeurs Mobilières."
      />

      {isDemo ? (
        <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />
      ) : (
        <p className="text-xs text-muted-foreground">
          Source : {source?.name ?? "non renseignée"} · Dernière actualisation : {source?.lastSyncAt ? formatDateTime(source.lastSyncAt) : "inconnue"} · Cours de clôture du{" "}
          {formatDate(lastPriceDate)} (pas de temps réel)
        </p>
      )}
      {source?.status === "erreur" && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-negative/40 bg-negative-soft p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 text-negative" aria-hidden />
          La dernière synchronisation des données a échoué. Les cours affichés peuvent être anciens.
        </div>
      )}

      {indices.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {indices.map((i) => (
              <div key={i.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1 text-sm font-medium">
                    {i.name}
                    {i.description && <InfoHint label={`À propos de ${i.name}`} text={i.description} />}
                  </p>
                  {i.isDemo && <span className="text-[10px] text-gold-text">fictif</span>}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="tabular text-xl font-semibold">{i.value != null ? formatNumber(i.value, 2) : "—"}</p>
                  <Trend value={i.changePct} className="text-sm" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Au {formatDate(i.valueDate)}</p>
              </div>
            ))}
          </div>
          {composite && (
            <SectionCard className="lg:col-span-2" title={`Évolution · ${composite.name}`} description={composite.isDemo ? "Indice fictif de démonstration" : undefined}>
              <PriceChart data={compositeHistory} unit="points" label={composite.name} />
            </SectionCard>
          )}
        </div>
      )}

      {quotes.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Aucune cotation disponible"
          description="Les données de marché n'ont pas encore été chargées. Un administrateur doit configurer une source de données."
        />
      ) : (
        <MarketTable quotes={quotes} followedIds={[...watchlist.securityIds]} />
      )}
    </div>
  );
}
