import type { Metadata } from "next";
import { Download, FileUp, Wallet } from "lucide-react";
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
import { CashSection, type CashView } from "@/components/portfolio/cash-section";
import { AddTransactionButton } from "@/components/portfolio/transaction-dialog";
import { healthSentences, pct1, PortfolioHealth } from "@/components/portfolio/portfolio-health";
import { PortfolioSwitcher } from "@/components/portfolio/portfolio-switcher";
import { TransactionsTable, type TransactionListItem } from "@/components/portfolio/transactions-table";
import { DeleteTrainingButton } from "@/components/training/delete-training-button";
import { TrainingOrderButton } from "@/components/training/order-dialog";
import { TrainingView } from "@/components/training/training-view";
import type { SecurityOption } from "@/components/portfolio/types";
import { buttonVariants } from "@/components/ui/button";
import { getAiProvider } from "@/lib/ai/provider";
import { cashSummary, sumCash } from "@/lib/finance/cash";
import { compareWithIndex, healthFacts } from "@/lib/finance/health";
import { allocation, portfolioTimeline } from "@/lib/finance/portfolio";
import { adjustPricesForSplits, adjustTradesForSplits } from "@/lib/finance/splits";
import { formatDate, formatFCFA, formatNumber, formatPct, todayISO, trendClass } from "@/lib/format";
import { shiftDays } from "@/lib/market/history";
import { cn } from "@/lib/utils";
import { getIndexSeries, getLatestQuotes, getMarketSourceStatus, getPriceHistories } from "@/server/queries/market";
import { getCashMovements } from "@/server/queries/cash";
import { getDividendPayments, getPortfolioOverview, getPortfolios, toTrades } from "@/server/queries/portfolio";
import { getTrainingOverview, getTrainingPortfolios, getTrainingSgiOptions } from "@/server/queries/training";

export const metadata: Metadata = { title: "Portefeuille" };

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ p?: string; e?: string; entrainement?: string }> }) {
  const { p, e, entrainement } = await searchParams;
  const [portfolios, training, trainingSgis] = await Promise.all([getPortfolios(), getTrainingPortfolios(), getTrainingSgiOptions()]);
  const trainingOptions = training.map((x) => ({ id: x.id, name: x.name }));
  const currentTraining = training.find((x) => x.id === e)?.id ?? null;

  // Portefeuille d'entraînement (argent fictif) : écran à part, jamais mélangé aux vrais portefeuilles
  if (currentTraining) {
    const data = await getTrainingOverview(currentTraining);
    if (data) {
      const held = Object.fromEntries(data.summary.portfolio.positions.filter((x) => x.quantity > 0).map((x) => [x.securityId, x.quantity]));
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Entraînement · argent fictif"
            title={data.portfolio.name}
            description="Exercez-vous à acheter et vendre de vraies actions de la BRVM, au cours officiel et avec les frais réels d'une SGI, sans risquer d'argent."
            actions={
              <>
                <DeleteTrainingButton id={data.portfolio.id} name={data.portfolio.name} />
                <TrainingOrderButton
                  portfolioId={data.portfolio.id}
                  securities={data.official.prices}
                  sessionDate={data.official.sessionDate}
                  schedule={data.broker?.schedule ?? null}
                  brokerName={data.broker?.name ?? "la SGI choisie"}
                  cash={data.summary.cash}
                  held={held}
                />
              </>
            }
          />
          <PortfolioSwitcher portfolios={portfolios.map((x) => ({ id: x.id, name: x.name }))} current={null} training={trainingOptions} currentTraining={currentTraining} trainingSgis={trainingSgis} />
          <TrainingView data={data} />
          <Disclaimer />
        </div>
      );
    }
  }

  const current = portfolios.find((x) => x.id === p)?.id ?? null;
  const defaultPortfolioId = current ?? portfolios.find((x) => x.is_default)?.id ?? portfolios[0]?.id ?? "";

  const [overview, quotes, source, payments, cashMovements] = await Promise.all([getPortfolioOverview(current), getLatestQuotes(), getMarketSourceStatus(), getDividendPayments(), getCashMovements()]);
  const { summary, transactions, meta, lastPriceDate, hasDemoPrices, splits, splitNotes } = overview;

  const securities: SecurityOption[] = quotes.map((q) => ({
    id: q.securityId,
    symbol: q.symbol,
    name: q.companyName,
    lastPrice: q.close,
    priceIsDemo: q.isDemo,
    splits: overview.splits.get(q.securityId),
  }));
  const portfolioOptions = portfolios.map((x) => ({ id: x.id, name: x.name }));
  const dividendsReceived = payments
    .filter((d) => !current || d.portfolio_id === current)
    .reduce((s, d) => s + Number(d.net_amount), 0);

  const open = summary.positions.filter((x) => x.quantity > 0).sort((a, b) => (b.marketValue ?? b.costBasis) - (a.marketValue ?? a.costBasis));
  const byCompany = allocation(open.map((x) => ({ key: `${meta[x.securityId]?.symbol} · ${meta[x.securityId]?.name}`, value: x.marketValue ?? x.costBasis })));
  const bySector = allocation(open.map((x) => ({ key: meta[x.securityId]?.sector ?? "Non classé", value: x.marketValue ?? x.costBasis })));
  const totalValue = open.reduce((s, x) => s + (x.marketValue ?? x.costBasis), 0);

  // Espèces : un solde par portefeuille suivi (mouvements, opérations telles que saisies, dividendes nets)
  const portfolioName = new Map(portfolios.map((x) => [x.id, x.name]));
  const shownPortfolios = current ? portfolios.filter((x) => x.id === current) : portfolios;
  const cashRows = shownPortfolios.flatMap((pf) => {
    const summary = cashSummary(
      cashMovements.filter((m) => m.portfolioId === pf.id),
      transactions.filter((t) => t.portfolioId === pf.id),
      payments.filter((d) => d.portfolio_id === pf.id).map((d) => ({ date: d.payment_date, net: Number(d.net_amount) })),
    );
    return summary ? [{ portfolioName: pf.name, summary }] : [];
  });
  const cashView: CashView = {
    rows: cashRows,
    total: sumCash(cashRows.map((r) => r.summary)),
    movements: cashMovements.filter((m) => !current || m.portfolioId === current).map((m) => ({ ...m, portfolioName: portfolioName.get(m.portfolioId) ?? "" })),
    securitiesValue: totalValue,
    unlinkedDividends: payments.filter((d) => !d.portfolio_id).length,
  };
  const cashCard = (
    <CashSection
      view={cashView}
      portfolios={portfolioOptions}
      defaultPortfolioId={defaultPortfolioId}
      withStart={[...new Set(cashMovements.filter((m) => m.kind === "solde_depart").map((m) => m.portfolioId))]}
      showPortfolio={!current && portfolios.length > 1}
    />
  );

  // Évolution : valeur de marché vs coût de revient sur les dates de cotation disponibles
  // Opérations et cours exprimés en actions d'aujourd'hui (fractionnements compris)
  const trades = adjustTradesForSplits(toTrades(transactions), splits);
  const ids = [...new Set(trades.map((t) => t.securityId))];
  const firstTrade = trades.reduce<string | null>((m, t) => (!m || t.date < m ? t.date : m), null);
  // Cours lus depuis la première opération (3 ans au plus), pour tracer l'évolution complète
  const today = todayISO();
  const oldest = shiftDays(today, -1100);
  const from = firstTrade ? shiftDays(firstTrade, -7) : shiftDays(today, -31);
  const since = from < oldest ? oldest : from;
  const [rawHistories, composite] = await Promise.all([getPriceHistories(ids, since), open.length ? getIndexSeries("BRVM_COMPOSITE", since, hasDemoPrices) : Promise.resolve([])]);
  const histories = Object.fromEntries(Object.entries(rawHistories).map(([id, h]) => [id, adjustPricesForSplits(h, splits.get(id) ?? [])]));
  const dates = [...new Set(Object.values(histories).flatMap((h) => h.map((x) => x.date)))].filter((d) => !firstTrade || d >= firstTrade).sort();
  const timeline = dates.length ? portfolioTimeline(trades, histories, dates) : [];

  // Santé du portefeuille : constats chiffrés et comparaison à flux identiques avec le BRVM Composite
  const quoteById = new Map(quotes.map((q) => [q.securityId, q]));
  const facts = healthFacts(
    open.map((x) => ({
      securityId: x.securityId,
      symbol: meta[x.securityId]?.symbol ?? "?",
      name: meta[x.securityId]?.name ?? "",
      sector: meta[x.securityId]?.sector ?? "Non classé",
      country: quoteById.get(x.securityId)?.country ?? null,
      value: x.marketValue ?? x.costBasis,
    })),
    { sectors: new Set(quotes.map((q) => q.sector)).size, countries: new Set(quotes.map((q) => q.country)).size },
  );
  const comparison = compareWithIndex(toTrades(transactions), composite, totalValue, lastPriceDate ?? today);
  const healthQuestion = [
    "Explique-moi simplement les constats que BRVM PILOT affiche sur mon portefeuille, sans me dire quoi acheter ou vendre : « ",
    healthSentences(facts)
      .map((s) => s.text)
      .join(" "),
    " »",
    comparison.status === "ok"
      ? ` Depuis mon premier achat (${formatDate(comparison.since)}) : mon portefeuille ${pct1(comparison.portfolioGainPct, true)}, les mêmes montants dans le BRVM Composite ${pct1(comparison.indexGainPct, true)}.`
      : "",
    " Que dois-je comprendre et vérifier ?",
  ].join("");
  const assistantHref = open.length && getAiProvider() ? `/assistant?q=${encodeURIComponent(healthQuestion.slice(0, 600))}` : null;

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

      <PortfolioSwitcher portfolios={portfolioOptions} current={current} training={trainingOptions} trainingSgis={trainingSgis} openTraining={entrainement === "nouveau"} />

      {hasDemoPrices && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}

      {transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Aucune transaction pour l'instant"
          description="Ajoutez vos achats et ventes d'actions (date, quantité, prix, frais) depuis vos avis d'opéré, ou importez le relevé de votre SGI (photo, PDF, Excel) : l'IA prépare les lignes à vérifier. BRVM PILOT calcule ensuite automatiquement votre prix moyen, vos plus-values et la répartition de votre portefeuille."
        />
      ) : null}
      {transactions.length === 0 && portfolios.length > 0 && cashCard}
      {transactions.length > 0 && (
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
                            {splitNotes.has(x.securityId) && (
                              <sup className="ml-0.5 font-semibold text-gold-text" title={`Fractionnement ${splitNotes.get(x.securityId)} pris en compte`}>
                                f
                              </sup>
                            )}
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
                {open.some((x) => splitNotes.has(x.securityId)) && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    <sup className="font-semibold text-gold-text">f</sup> Fractionnement d&apos;actions pris en compte :{" "}
                    {open
                      .filter((x) => splitNotes.has(x.securityId))
                      .map((x) => `${meta[x.securityId]?.symbol} ${splitNotes.get(x.securityId)}`)
                      .join(" ; ")}
                    . Les achats antérieurs sont convertis en actions d&apos;aujourd&apos;hui (quantité × parité, prix ÷ parité) ; le montant payé ne change pas et vos saisies restent telles quelles dans l&apos;historique.
                  </p>
                )}
              </div>
            )}
          </SectionCard>

          {cashCard}

          {open.length > 0 && <PortfolioHealth facts={facts} comparison={comparison} unpriced={summary.unpricedPositions} isDemo={hasDemoPrices} assistantHref={assistantHref} />}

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
      </section>
      <Disclaimer />
    </div>
  );
}
