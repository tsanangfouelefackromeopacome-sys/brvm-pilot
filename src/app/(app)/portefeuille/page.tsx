import type { Metadata } from "next";
import { Download, FileUp, Split, Wallet } from "lucide-react";
import Link from "next/link";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { AllocationBars } from "@/components/charts/allocation-bars";
import { PortfolioTimelineChart } from "@/components/charts/portfolio-timeline-chart";
import { KpiGrid } from "@/components/dashboard/kpi-grid";
import { AddTransactionButton } from "@/components/portfolio/transaction-dialog";
import { PortfolioSwitcher } from "@/components/portfolio/portfolio-switcher";
import { TransactionsTable, type TransactionListItem } from "@/components/portfolio/transactions-table";
import type { SecurityOption } from "@/components/portfolio/types";
import { buttonVariants } from "@/components/ui/button";
import { allocation, portfolioTimeline } from "@/lib/finance/portfolio";
import { convertTradeForSplits, heldSplitNote } from "@/lib/finance/splits";
import { formatDate, formatFCFA, formatNumber, formatPct, todayISO, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLatestQuotes, getMarketSourceStatus, getPriceHistories } from "@/server/queries/market";
import { getDividendPayments, getPortfolioOverview, getPortfolios, toTrades } from "@/server/queries/portfolio";

export const metadata: Metadata = { title: "Portefeuille" };

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const portfolios = await getPortfolios();
  const current = portfolios.find((x) => x.id === p)?.id ?? null;
  const defaultPortfolioId = current ?? portfolios.find((x) => x.is_default)?.id ?? portfolios[0]?.id ?? "";

  const [overview, quotes, source, payments] = await Promise.all([getPortfolioOverview(current), getLatestQuotes(), getMarketSourceStatus(), getDividendPayments()]);
  const { summary, transactions, meta, lastPriceDate, hasDemoPrices, splits } = overview;
  const today = todayISO();

  const securities: SecurityOption[] = quotes.map((q) => ({
    id: q.securityId,
    symbol: q.symbol,
    name: q.companyName,
    lastPrice: q.close,
    priceIsDemo: q.isDemo,
    splits: splits.get(q.securityId),
  }));
  const portfolioOptions = portfolios.map((x) => ({ id: x.id, name: x.name }));
  const dividendsReceived = payments
    .filter((d) => !current || d.portfolio_id === current)
    .reduce((s, d) => s + Number(d.net_amount), 0);

  const open = summary.positions.filter((x) => x.quantity > 0).sort((a, b) => (b.marketValue ?? b.costBasis) - (a.marketValue ?? a.costBasis));
  const byCompany = allocation(open.map((x) => ({ key: `${meta[x.securityId]?.symbol} · ${meta[x.securityId]?.name}`, value: x.marketValue ?? x.costBasis })));
  const bySector = allocation(open.map((x) => ({ key: meta[x.securityId]?.sector ?? "Non classé", value: x.marketValue ?? x.costBasis })));
  const totalValue = open.reduce((s, x) => s + (x.marketValue ?? x.costBasis), 0);
  // Positions dont la quantité a été convertie par un fractionnement survenu pendant la détention
  const splitNotes = open.flatMap((x) => x.splitAdjustments.map((a) => ({ key: `${x.securityId}-${a.date}`, symbol: meta[x.securityId]?.symbol, note: heldSplitNote(a) })));

  // Évolution : valeur de marché vs coût de revient sur les dates de cotation disponibles
  const trades = toTrades(transactions);
  const ids = [...new Set(trades.map((t) => t.securityId))];
  const histories = await getPriceHistories(ids, 190);
  const firstTrade = trades.reduce<string | null>((m, t) => (!m || t.date < m ? t.date : m), null);
  const dates = [...new Set(Object.values(histories).flatMap((h) => h.map((x) => x.date)))].filter((d) => !firstTrade || d >= firstTrade).sort();
  const timeline = dates.length ? portfolioTimeline(trades, histories, dates, splits) : [];

  const items: TransactionListItem[] = transactions.map((t) => ({
    id: t.id,
    portfolioId: t.portfolioId,
    securityId: t.securityId,
    side: t.side,
    date: t.date,
    quantity: t.quantity,
    unitPrice: t.unitPrice,
    fees: t.fees,
    broker: t.broker,
    notes: t.notes,
    symbol: t.symbol,
    companyName: t.companyName,
    conversion: convertTradeForSplits(t, splits.get(t.securityId) ?? [], today),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon portefeuille"
        description="Vos positions, votre prix moyen d'achat et vos plus-values, calculés à partir des transactions que vous saisissez."
        actions={
          <>
            {transactions.length > 0 && (
              <a href={`/portefeuille/export${current ? `?p=${current}` : ""}`} className={buttonVariants({ variant: "outline", size: "lg" })} download>
                <Download /> Exporter (CSV)
              </a>
            )}
            <Link href={`/portefeuille/importer${current ? `?p=${current}` : ""}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <FileUp /> Importer un relevé
            </Link>
            <AddTransactionButton securities={securities} portfolios={portfolioOptions} defaultPortfolioId={defaultPortfolioId} />
          </>
        }
      />

      <PortfolioSwitcher portfolios={portfolioOptions} current={current} />

      {hasDemoPrices && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}

      {transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Aucune transaction pour l'instant"
          description="Ajoutez vos achats et ventes d'actions (date, quantité, prix, frais) depuis vos avis d'opéré, ou importez le relevé de votre SGI (photo, PDF, Excel) : l'IA prépare les lignes à vérifier. BRVM PILOT calcule ensuite automatiquement votre prix moyen, vos plus-values et la répartition de votre portefeuille."
        />
      ) : (
        <>
          <KpiGrid summary={summary} dividendsReceived={dividendsReceived} />
          {summary.unpricedPositions > 0 && (
            <p className="text-xs text-muted-foreground">
              {summary.unpricedPositions} position(s) sans cours disponible : elles sont valorisées à leur coût de revient.
            </p>
          )}

          <SectionCard
            title="Positions"
            description={lastPriceDate ? `Valorisées au dernier cours connu (clôture du ${formatDate(lastPriceDate)})` : undefined}
          >
            {open.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune position ouverte : tous vos titres ont été vendus.</p>
            ) : (
              <div className="relative -mx-1 overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="px-1 py-2 text-left font-medium">Société</th>
                      <th className="px-1 py-2 text-right font-medium">Quantité</th>
                      <th className="px-1 py-2 text-right font-medium">
                        <span className="inline-flex items-center gap-1">
                          PMP
                          <InfoHint label="Prix moyen pondéré" text="Prix moyen pondéré d'achat par action, frais d'achat inclus. Il ne change pas lors d'une vente." />
                        </span>
                      </th>
                      <th className="px-1 py-2 text-right font-medium">Dernier cours</th>
                      <th className="px-1 py-2 text-right font-medium">Coût de revient</th>
                      <th className="px-1 py-2 text-right font-medium">Valeur</th>
                      <th className="px-1 py-2 text-right font-medium">Plus-value latente</th>
                      <th className="px-1 py-2 text-right font-medium">Poids</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {open.map((x) => {
                      const m = meta[x.securityId];
                      const weight = totalValue > 0 ? ((x.marketValue ?? x.costBasis) / totalValue) * 100 : null;
                      return (
                        <tr key={x.securityId}>
                          <td className="px-1 py-2.5">
                            <Link href={`/marche/${m?.symbol}`} className="font-semibold hover:text-gold-text">
                              {m?.symbol}
                            </Link>
                            <span className="block max-w-[200px] truncate text-xs text-muted-foreground">{m?.name}</span>
                          </td>
                          <td className="tabular px-1 py-2.5 text-right">
                            {formatNumber(x.quantity)}
                            {x.splitAdjustments.length > 0 && <span className="block text-xs text-muted-foreground">après fractionnement</span>}
                          </td>
                          <td className="tabular px-1 py-2.5 text-right">{formatFCFA(x.averageCost, { decimals: 2 })}</td>
                          <td className="tabular px-1 py-2.5 text-right">{formatFCFA(x.lastPrice)}</td>
                          <td className="tabular px-1 py-2.5 text-right">{formatFCFA(x.costBasis)}</td>
                          <td className="tabular px-1 py-2.5 text-right font-medium">{formatFCFA(x.marketValue)}</td>
                          <td className={cn("tabular px-1 py-2.5 text-right font-medium", trendClass(x.unrealizedPnl))}>
                            {formatFCFA(x.unrealizedPnl, { signed: true })}
                            <span className="block text-xs">{formatPct(x.unrealizedPnlPct, { signed: true })}</span>
                          </td>
                          <td className="tabular px-1 py-2.5 text-right text-muted-foreground">{formatPct(weight)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {splitNotes.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
                {splitNotes.map((n) => (
                  <li key={n.key} className="flex items-start gap-1.5">
                    <Split className="mt-0.5 size-3.5 shrink-0 text-gold-text" aria-hidden />
                    <span>
                      <span className="font-medium text-foreground">{n.symbol}</span> : {n.note}. Quantité, PMP, valeur et plus-values sont calculés en actions actuelles ; vos transactions enregistrées
                      (avis d'opéré) ne sont pas modifiées.
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard title="Répartition par société" description="Part de chaque titre dans la valeur du portefeuille">
              <AllocationBars items={byCompany} />
            </SectionCard>
            <SectionCard title="Répartition par secteur" description="Diversification sectorielle">
              <AllocationBars items={bySector} />
            </SectionCard>
          </div>

          <SectionCard
            title="Évolution du portefeuille"
            description={hasDemoPrices ? "Calculée à partir des cours fictifs de démonstration" : "Valeur au dernier cours connu de chaque séance, comparée à votre coût de revient"}
          >
            <PortfolioTimelineChart data={timeline} />
          </SectionCard>

          <SectionCard title="Historique des transactions" description={`${transactions.length} opération(s)`}>
            <TransactionsTable items={items} securities={securities} portfolios={portfolioOptions} defaultPortfolioId={defaultPortfolioId} />
          </SectionCard>
        </>
      )}

      <section className="rounded-xl border bg-muted/20 p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">Méthode de calcul</p>
        <p className="mt-1">
          Prix moyen pondéré (PMP) = (montant des achats + frais d'achat) ÷ quantité achetée. Lors d'une vente, la plus-value réalisée = produit net de la vente (après frais) − PMP × quantité vendue. Plus-value latente =
          valeur au dernier cours − coût de revient des titres détenus. Rendement global = (plus-values réalisées + latentes) ÷ total des achats. Les dividendes ne sont pas inclus dans ce rendement : ils sont suivis dans
          l'espace Dividendes.
        </p>
        <p className="mt-2">
          Fractionnements : une transaction saisie avant un fractionnement (ou un regroupement) publié par la BRVM est convertie au calcul — quantité × nouvelles actions ÷ anciennes, prix unitaire × anciennes ÷
          nouvelles, frais et montant total inchangés. Exemple : 28 Sonatel achetées à 25 000 FCFA avant le fractionnement 10 pour 1 du 26/10/2026 = 280 actions à 2 500 FCFA. La transaction enregistrée reste
          celle de votre avis d'opéré.
        </p>
      </section>
      <Disclaimer />
    </div>
  );
}
