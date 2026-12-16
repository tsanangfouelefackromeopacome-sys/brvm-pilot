import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { Trend } from "@/components/common/trend";
import { PriceChart } from "@/components/charts/price-chart";
import { BocSource } from "@/components/market/boc-source";
import { MarketTable } from "@/components/market/market-table";
import { MarketTabs } from "@/components/market/market-tabs";
import { formatCompactFCFA, formatDate, formatDateTime, formatNumber, formatPct } from "@/lib/format";
import { getIndexHistory, getIndices, getLatestMarketSession, getLatestQuotes, getMarketSourceStatus, getWatchlist } from "@/server/queries/market";

export const metadata: Metadata = { title: "Marché BRVM" };

export default async function MarketPage() {
  const [quotes, allIndices, source, watchlist, session] = await Promise.all([
    getLatestQuotes(),
    getIndices(),
    getMarketSourceStatus(),
    getWatchlist(),
    getLatestMarketSession(),
  ]);
  // Indices phares en cartes ; les autres (Principal, sectoriels…) dans un tableau compact
  const indices = allIndices.filter((i) => i.position <= 3);
  const otherIndices = allIndices.filter((i) => i.position > 3 && i.value != null);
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
      <MarketTabs />

      {isDemo ? (
        <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />
      ) : session ? (
        <BocSource session={session} />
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
                <p className="mt-1 text-xs text-muted-foreground">
                  Au {formatDate(i.valueDate)}
                  {i.ytdChangePct != null && ` · ${formatPct(i.ytdChangePct, { signed: true })} depuis janvier`}
                </p>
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

      {session && !isDemo && (
        <SectionCard title={`Résumé de la séance du ${formatDate(session.sessionDate)}`} description={
            session.provisional
              ? "Chiffres provisoires affichés sur brvm.org ; hausses, baisses, PER et rendement moyens arrivent avec le Bulletin Officiel de la Cote"
              : "Chiffres publiés dans le Bulletin Officiel de la Cote"
          }>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <SessionStat label="Capitalisation des actions" value={session.capitalisation != null ? `${formatNumber(session.capitalisation / 1e9)} Md FCFA` : "—"} extra={<Trend value={session.capitalisationChangePct} className="text-xs" />} />
            <SessionStat label="Valeur échangée" value={formatCompactFCFA(session.tradedValue)} />
            <SessionStat label="Titres échangés (volume)" value={formatNumber(session.volume)} />
            <SessionStat
              label="Hausses · baisses · inchangés"
              value={
                <>
                  <span className="text-positive">{session.upCount ?? "—"}</span> · <span className="text-negative">{session.downCount ?? "—"}</span> ·{" "}
                  <span className="text-muted-foreground">{session.flatCount ?? "—"}</span>
                </>
              }
            />
            <SessionStat label="Sociétés échangées" value={session.tradedCount != null && session.listedCount != null ? `${session.tradedCount} sur ${session.listedCount}` : formatNumber(session.tradedCount)} />
            <SessionStat label="PER moyen du marché" value={session.marketPer != null ? formatNumber(session.marketPer, 2) : "—"} hint="Price Earning Ratio moyen : cours rapporté au bénéfice par action." />
            <SessionStat label="Rendement net moyen" value={session.marketNetYield != null ? formatPct(session.marketNetYield) : "—"} hint="Dernier dividende net rapporté au cours, en moyenne sur le marché." />
          </dl>
        </SectionCard>
      )}

      {otherIndices.length > 0 && (
        <SectionCard title="Autres indices BRVM" description="Compartiment Principal, rendement global et indices sectoriels">
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">Indice</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">Valeur</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium sm:px-3">Jour</th>
                  <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell sm:px-5">Depuis janv.</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {otherIndices.map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-2 sm:px-5">
                      <span className="flex items-center gap-1">
                        {i.name}
                        {i.description && <InfoHint label={`À propos de ${i.name}`} text={i.description} />}
                      </span>
                    </td>
                    <td className="tabular px-2 py-2 text-right font-medium sm:px-3">{formatNumber(i.value, 2)}</td>
                    <td className="px-4 py-2 text-right sm:px-3">
                      <Trend value={i.changePct} className="text-xs" />
                    </td>
                    <td className="hidden px-4 py-2 text-right sm:table-cell sm:px-5">
                      <Trend value={i.ytdChangePct} className="text-xs" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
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

function SessionStat({ label, value, extra, hint }: { label: string; value: React.ReactNode; extra?: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint && <InfoHint label={label} text={hint} />}
      </dt>
      <dd className="tabular mt-0.5 flex flex-wrap items-baseline gap-x-2 font-semibold">
        {value}
        {extra}
      </dd>
    </div>
  );
}
