import type { Metadata } from "next";
import { ArrowLeft, ExternalLink, FileText, Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoBadge, DemoDataNotice } from "@/components/common/demo-notice";
import { Disclaimer } from "@/components/common/disclaimer";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { Trend } from "@/components/common/trend";
import { StockChart } from "@/components/charts/stock-chart";
import { BocSource } from "@/components/market/boc-source";
import { InvestorSentiment } from "@/components/market/investor-sentiment";
import { PriceAlertButton } from "@/components/market/price-alert-button";
import { YieldPriceEstimator } from "@/components/market/yield-price-estimator";
import { WatchButton } from "@/components/market/watch-button";
import { buttonVariants } from "@/components/ui/button";
import { PUBLICATION_TYPE_LABEL } from "@/lib/content/constants";
import { financialRatios } from "@/lib/finance/company-ratios";
import { dividendYield, perShareAmounts } from "@/lib/finance/dividends";
import { formatCompactFCFA, formatDate, formatDateTime, formatFCFA, formatNumber, formatPct, todayISO, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adjustPricesForSplits, perShareFactorSince, splitsLabelSince } from "@/lib/finance/splits";
import { yearStats } from "@/lib/market/history";
import { nextSessionDay } from "@/lib/market/brvm-calendar";
import { DAILY_LIMIT_PCT, priceLimits, referenceAdjustment } from "@/lib/tools/price-limits";
import { DIVIDEND_STATUS_LABEL, SOURCE_TYPE_LABEL, getStockSplits, referencePerShare } from "@/server/queries/dividends";
import { getCompanyBySymbol, getLatestMarketSession, getMarketSourceStatus, getPriceHistory, getWatchlist } from "@/server/queries/market";
import { getPortfolioOverview } from "@/server/queries/portfolio";
import { getPriceAlerts } from "@/server/queries/alerts";
import { getSentiment } from "@/server/queries/sentiment";
import { ScrollRegion } from "@/components/ui/scroll-region";

type Params = Promise<{ symbole: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { symbole } = await params;
  return { title: symbole.toUpperCase() };
}

export default async function CompanyPage({ params }: { params: Params }) {
  const { symbole } = await params;
  if (!/^[A-Za-z0-9]{2,12}$/.test(symbole)) notFound();
  const data = await getCompanyBySymbol(symbole);
  if (!data) notFound();
  const { security, company, quote, dividends, financials, publications, news } = data;
  const ratios = financialRatios(financials.map((f) => ({ fiscal_year: f.fiscal_year, revenue: f.revenue === null ? null : Number(f.revenue), net_income: f.net_income === null ? null : Number(f.net_income), equity: f.equity === null ? null : Number(f.equity), shares_outstanding: f.shares_outstanding === null ? null : Number(f.shares_outstanding) })));
  const showEps = financials.some((f) => f.shares_outstanding);

  const [history, watchlist, source, overview, session, splitsBySecurity, alerts, sentiment] = await Promise.all([
    getPriceHistory(security.id, 760),
    getWatchlist(),
    getMarketSourceStatus(),
    getPortfolioOverview(),
    getLatestMarketSession(),
    getStockSplits(),
    getPriceAlerts(security.id),
    getSentiment(security.id),
  ]);
  const splits = splitsBySecurity.get(security.id) ?? [];
  const position = overview.summary.positions.find((p) => p.securityId === security.id && p.quantity > 0);
  const last = history[history.length - 1];
  // Cours d'avant un fractionnement ramenés à l'action actuelle, pour que la courbe reste comparable
  const closes = adjustPricesForSplits(
    history.map((h) => ({ date: h.date, close: Number(h.close) })),
    splits,
    todayISO(),
  );
  // Ouvertures ramenées à l'action actuelle avec le même coefficient que la clôture du jour
  const ohlc = history.map((h, i) => {
    const raw = Number(h.close);
    const factor = raw > 0 ? closes[i].close / raw : 1;
    return { date: h.date, open: h.open === null ? null : Number(h.open) * factor, close: closes[i].close, volume: h.volume === null ? null : Number(h.volume), change: h.changePct == null ? null : Number(h.changePct) };
  });
  const year = yearStats(closes);
  // Tant que l'historique couvre moins d'un an, on indique sa date de début
  const periodLabel = year && !year.full ? `depuis le ${formatDate(year.from)}` : "sur 1 an";
  const splitNote = splits.some((s) => history.length && s.date > history[0].date)
    ? ` Les cours d'avant le fractionnement ${splitsLabelSince(splits, history[0].date)} sont ramenés à l'action actuelle.`
    : "";
  const price = quote?.close ?? null;
  const dividendRows = dividends.map((d) => {
    const amounts = perShareAmounts(d.amount_per_share === null ? null : Number(d.amount_per_share), d.net_amount_per_share === null ? null : Number(d.net_amount_per_share), d.withholding_rate === null ? null : Number(d.withholding_rate));
    const ref = referencePerShare(amounts);
    // Versé avant un fractionnement : ramené à l'action actuelle pour le comparer au cours du jour
    const factor = perShareFactorSince(splits, d.ex_date ?? d.payment_date);
    const splitLabel = factor !== 1 ? splitsLabelSince(splits, d.ex_date ?? d.payment_date) : null;
    return { ...d, amounts, currentRef: ref === null ? null : Math.round(ref * factor * 10_000) / 10_000, splitLabel };
  });
  const lastPaid = dividendRows.find((d) => d.status === "verse" && d.currentRef !== null);
  const lastRef = lastPaid ? lastPaid.currentRef : null;
  const historicalYield = lastRef !== null && price ? dividendYield(lastRef, price) : null;
  const isDemo = Boolean(quote?.is_demo);
  // Fourchette de la séance qui suit la dernière clôture (±7,5 %), sauf si un détachement ou un
  // fractionnement change le cours de référence ce jour-là
  const nextDay = quote?.price_date ? nextSessionDay(quote.price_date) : null;
  const adjustment =
    quote?.price_date && nextDay
      ? referenceAdjustment(quote.price_date, nextDay, [
          ...dividends.filter((d) => d.ex_date).map((d) => ({ date: d.ex_date as string, kind: "dividende" as const })),
          ...splits.map((s) => ({ date: s.date, kind: "fractionnement" as const })),
        ])
      : null;
  const limits = price && !quote?.suspended && !adjustment?.nextSession ? priceLimits(price) : null;

  return (
    <div className="space-y-6">
      <Link data-back-link href="/marche" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Marché BRVM
      </Link>

      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-gold/40 bg-gold-soft px-2 py-0.5 text-xs font-semibold tracking-wider text-gold-text">{security.symbol}</span>
            {quote?.suspended && (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground" title="Cotation suspendue par la BRVM">
                Cotation suspendue
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              {company.sector} · {company.country}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{company.name}</h1>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="tabular text-3xl font-semibold">{price != null ? formatFCFA(price) : "Cours indisponible"}</p>
            <Trend value={quote?.change_pct ?? null} className="text-base" />
            <p className="text-xs text-muted-foreground">
              Clôture du {formatDate(quote?.price_date ?? null)}
              {quote?.ytd_change_pct != null && ` · ${formatPct(quote.ytd_change_pct, { signed: true })} depuis janvier`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <WatchButton securityId={security.id} symbol={security.symbol} followed={watchlist.securityIds.has(security.id)} withLabel />
          {!isDemo && <PriceAlertButton securityId={security.id} symbol={security.symbol} price={price} alerts={alerts} withLabel />}
          <Link href={`/portefeuille?ajouter=1&titre=${security.symbol}`} className={buttonVariants({ size: "lg" })}>
            <Plus /> Enregistrer une transaction
          </Link>
        </div>
      </header>

      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {!company.reference_verified && (
        <p className="flex items-start gap-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
          Fiche de référence (nom, secteur, pays) non encore vérifiée par l'équipe auprès des publications officielles de la BRVM.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <SectionCard title="Historique du cours" description={isDemo ? "Cours fictifs de démonstration" : `Source : ${source?.name ?? "—"}`}>
            <StockChart data={closes} ohlc={isDemo ? undefined : ohlc} label={`Cours ${security.symbol}`} />
            {splitNote && <p className="mt-2 text-xs text-muted-foreground">{splitNote.trim()}</p>}
          </SectionCard>

          <SectionCard title="Historique des dividendes" description="Dividende par action par exercice : net (après IRVM, publié par la BRVM) et brut">
            {dividends.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {quote?.last_dividend_net != null
                  ? `Dernier dividende net par action publié dans le Bulletin Officiel de la Cote : ${formatFCFA(quote.last_dividend_net, { decimals: 2 })}${quote.last_dividend_date ? `, payé le ${formatDate(quote.last_dividend_date)}` : ""}. L'historique détaillé n'est pas encore enregistré.`
                  : "Aucun dividende enregistré pour cette société."}
              </p>
            ) : (
              <ScrollRegion label="Dividendes, tableau défilant" className="relative -mx-1 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="px-1 py-2 text-left font-medium">Exercice</th>
                      <th className="px-1 py-2 text-right font-medium">Net / action</th>
                      <th className="px-1 py-2 text-right font-medium">Brut / action</th>
                      <th className="px-1 py-2 text-right font-medium">
                        <span className="inline-flex items-center gap-1">
                          Rendement net*
                          <InfoHint label="Rendement" text="Dividende net par action (après IRVM, montant publié par la BRVM) ÷ cours de référence × 100 ; le brut sert si le net est inconnu. Ici, le cours de référence est le dernier cours connu : c'est un rendement historique, pas une promesse de revenu futur." />
                        </span>
                      </th>
                      <th className="px-1 py-2 text-left font-medium">Détachement</th>
                      <th className="px-1 py-2 text-left font-medium">Paiement</th>
                      <th className="px-1 py-2 text-left font-medium">Statut</th>
                      <th className="px-1 py-2 text-left font-medium">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {dividendRows.map((d) => (
                      <tr key={d.id}>
                        <td className="px-1 py-2.5">{d.fiscal_year}</td>
                        <td className="tabular px-1 py-2.5 text-right font-medium">
                          {d.amounts.net !== null ? formatFCFA(d.amounts.net, { decimals: 2 }) : d.amount_note ? <span className="text-xs font-normal text-muted-foreground">{d.amount_note}</span> : "—"}
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">
                          {d.amounts.gross !== null ? formatFCFA(d.amounts.gross, { decimals: 2 }) : "—"}
                          {d.amounts.rate !== null && <span className="block text-[11px] text-muted-foreground">IRVM {formatPct(d.amounts.rate)}</span>}
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">
                          {price && d.currentRef !== null ? formatPct(dividendYield(d.currentRef, price)) : "—"}
                          {d.splitLabel && d.currentRef !== null && (
                            <span className="block text-[11px] text-muted-foreground" title={`Fractionnement ${d.splitLabel} : montant ramené à l'action actuelle pour le rendement`}>
                              soit {formatFCFA(d.currentRef, { decimals: 2 })} / action actuelle
                            </span>
                          )}
                        </td>
                        <td className="px-1 py-2.5 text-muted-foreground">{formatDate(d.ex_date)}</td>
                        <td className="px-1 py-2.5 text-muted-foreground">{formatDate(d.payment_date)}</td>
                        <td className="px-1 py-2.5">{DIVIDEND_STATUS_LABEL[d.status as keyof typeof DIVIDEND_STATUS_LABEL]}</td>
                        <td className="px-1 py-2.5 text-xs">
                          {d.source_url ? (
                            <a href={d.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold-text hover:underline">
                              {SOURCE_TYPE_LABEL[d.source_type as keyof typeof SOURCE_TYPE_LABEL]} <ExternalLink className="size-3" />
                            </a>
                          ) : (
                            <span className={d.source_type === "demo" ? "text-gold-text" : "text-muted-foreground"}>
                              {SOURCE_TYPE_LABEL[d.source_type as keyof typeof SOURCE_TYPE_LABEL]}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-muted-foreground">
                  * Rendement calculé sur le dernier cours connu ({price ? formatFCFA(price) : "—"}).
                  {splits.length > 0 &&
                    ` Fractionnement${splits.length > 1 ? "s" : ""} de l'action : ${splits.map((s) => `${s.newShares} pour ${s.oldShares} le ${formatDate(s.date)}`).join(", ")} ; les dividendes versés avant sont ramenés à l'action actuelle pour le rendement.`}
                </p>
              </ScrollRegion>
            )}
            {!isDemo && quote?.last_dividend_net != null && quote.last_dividend_net > 0 && (
              <YieldPriceEstimator symbol={security.symbol} dividendNet={Number(quote.last_dividend_net)} dividendDate={quote.last_dividend_date ?? null} close={price} />
            )}
          </SectionCard>

          <SectionCard title="Données financières" description="Comptes annuels publiés par la société, montants en FCFA">
            {financials.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune donnée financière enregistrée. Consultez les états financiers publiés par la société.</p>
            ) : (
              <>
                <ScrollRegion label="Données financières, tableau défilant" className="relative -mx-1 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th className="px-1 py-2 text-left font-medium">Exercice</th>
                        <th className="px-1 py-2 text-right font-medium">Chiffre d&apos;affaires / PNB*</th>
                        <th className="px-1 py-2 text-right font-medium">Résultat net</th>
                        <th className="px-1 py-2 text-right font-medium">Capitaux propres</th>
                        <th className="px-1 py-2 text-right font-medium">Marge nette</th>
                        <th className="px-1 py-2 text-right font-medium">
                          <span className="inline-flex items-center gap-1">
                            Rentabilité des fonds propres
                            <InfoHint label="Rentabilité des capitaux propres" text="Résultat net ÷ capitaux propres de fin d'exercice (ROE)." />
                          </span>
                        </th>
                        {showEps && <th className="px-1 py-2 text-right font-medium">Bénéfice par action</th>}
                        <th className="px-1 py-2 text-left font-medium">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {financials.map((f) => {
                        const r = ratios.get(f.fiscal_year);
                        return (
                          <tr key={f.id}>
                            <td className="px-1 py-2.5">
                              {f.fiscal_year} {f.is_demo && <span className="ml-1 text-[10px] text-gold-text">fictif</span>}
                            </td>
                            <td className="tabular px-1 py-2.5 text-right">
                              {formatCompactFCFA(f.revenue)}
                              {r?.revenueChangePct != null && <span className={cn("block text-xs", trendClass(r.revenueChangePct))}>{formatPct(r.revenueChangePct, { signed: true })} sur un an</span>}
                            </td>
                            <td className={cn("tabular px-1 py-2.5 text-right", trendClass(f.net_income))}>
                              {formatCompactFCFA(f.net_income)}
                              {r?.netIncomeChangePct != null && <span className={cn("block text-xs", trendClass(r.netIncomeChangePct))}>{formatPct(r.netIncomeChangePct, { signed: true })} sur un an</span>}
                            </td>
                            <td className="tabular px-1 py-2.5 text-right">{formatCompactFCFA(f.equity)}</td>
                            <td className="tabular px-1 py-2.5 text-right">{r?.netMarginPct != null ? formatPct(r.netMarginPct) : "—"}</td>
                            <td className="tabular px-1 py-2.5 text-right">{r?.roePct != null ? formatPct(r.roePct) : "—"}</td>
                            {showEps && <td className="tabular px-1 py-2.5 text-right">{r?.eps != null ? formatFCFA(r.eps, { decimals: 2 }) : "—"}</td>}
                            <td className="px-1 py-2.5">
                              {f.source_url ? (
                                <a href={f.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs underline underline-offset-2" title={f.source_label || undefined}>
                                  Document <ExternalLink className="size-3" aria-hidden />
                                  <span className="sr-only">{f.source_label ? `: ${f.source_label}` : ""} (nouvel onglet)</span>
                                </a>
                              ) : (
                                <span className="text-xs text-muted-foreground">{f.source_label || "—"}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </ScrollRegion>
                <p className="mt-3 text-xs text-muted-foreground">
                  * Pour une banque : produit net bancaire. Évolution sur un an calculée quand l&apos;exercice précédent est enregistré et positif. Marge nette = résultat net ÷
                  chiffre d&apos;affaires (ou PNB){showEps ? " ; bénéfice par action = résultat net ÷ nombre d'actions de l'exercice (avant un éventuel fractionnement survenu depuis)" : ""}.
                  Capitaux propres : hors subventions d&apos;investissement et provisions réglementées.
                </p>
              </>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          {position && (
            <SectionCard title="Ma position">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <dt className="text-muted-foreground">Quantité</dt>
                <dd className="tabular text-right font-medium">{formatNumber(position.quantity)}</dd>
                <dt className="text-muted-foreground">Prix moyen (PMP)</dt>
                <dd className="tabular text-right font-medium">{formatFCFA(position.averageCost, { decimals: 2 })}</dd>
                <dt className="text-muted-foreground">Coût de revient</dt>
                <dd className="tabular text-right font-medium">{formatFCFA(position.costBasis)}</dd>
                <dt className="text-muted-foreground">Valeur actuelle</dt>
                <dd className="tabular text-right font-medium">{formatFCFA(position.marketValue)}</dd>
                <dt className="text-muted-foreground">Plus-value latente</dt>
                <dd className={cn("tabular text-right font-semibold", trendClass(position.unrealizedPnl))}>
                  {formatFCFA(position.unrealizedPnl, { signed: true })}
                  <span className="block text-xs font-medium">{formatPct(position.unrealizedPnlPct, { signed: true })}</span>
                </dd>
              </dl>
              <Link href="/portefeuille" className="mt-4 inline-block text-xs text-gold-text hover:underline">
                Voir mon portefeuille
              </Link>
            </SectionCard>
          )}

          <SectionCard title="Séance">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <dt className="text-muted-foreground">Ouverture</dt>
              <dd className="tabular text-right">{formatFCFA(last?.open ?? null)}</dd>
              {last?.high != null && last?.low != null && (
                <>
                  <dt className="text-muted-foreground">Plus haut / bas</dt>
                  <dd className="tabular text-right">
                    {formatNumber(last.high)} / {formatNumber(last.low)}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Clôture précédente</dt>
              <dd className="tabular text-right">{formatFCFA(quote?.previous_close ?? null)}</dd>
              {!isDemo && price != null && !quote?.suspended && (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    Fourchette de la séance suivante
                    <InfoHint
                      label="Fourchette de la séance suivante"
                      text={`À chaque séance, le cours d'une action ne peut s'écarter de plus de ${DAILY_LIMIT_PCT.toLocaleString("fr-FR")} % de son cours de référence, le dernier cours de clôture. Bornes arrondies au pas de cotation, vers l'intérieur de la fourchette.`}
                    />
                  </dt>
                  <dd className="tabular text-right">
                    {limits ? (
                      <>
                        {limits.low != null ? formatNumber(limits.low) : formatNumber(limits.lowExact, 2)} – {limits.high != null ? formatNumber(limits.high) : formatNumber(limits.highExact, 2)}
                        <span className="block text-[11px] text-muted-foreground">après la séance du {formatDate(quote?.price_date ?? null)}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Ajustée par la BRVM ({adjustment?.kind === "fractionnement" ? "fractionnement" : "détachement du dividende"})</span>
                    )}
                    {limits && adjustment && (
                      <span className="block text-[11px] text-muted-foreground">
                        {adjustment.kind === "fractionnement" ? "Fractionnement" : "Détachement du dividende"} le {formatDate(adjustment.date)} : la fourchette changera ce jour-là
                      </span>
                    )}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Volume</dt>
              <dd className="tabular text-right">{formatNumber(quote?.volume ?? null)}</dd>
              <dt className="text-muted-foreground">Valeur échangée</dt>
              <dd className="tabular text-right">{formatCompactFCFA(quote?.traded_value ?? null)}</dd>
              {year && (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    Plus haut {periodLabel}
                    <InfoHint label="Plus haut et plus bas" text="Cours de clôture le plus haut et le plus bas relevés dans les Bulletins Officiels de la Cote sur la période, ramenés à l'action actuelle en cas de fractionnement." />
                  </dt>
                  <dd className="tabular text-right">
                    {formatFCFA(year.high)}
                    <span className="block text-[11px] text-muted-foreground">le {formatDate(year.highDate)}</span>
                  </dd>
                  <dt className="text-muted-foreground">Plus bas {periodLabel}</dt>
                  <dd className="tabular text-right">
                    {formatFCFA(year.low)}
                    <span className="block text-[11px] text-muted-foreground">le {formatDate(year.lowDate)}</span>
                  </dd>
                </>
              )}
              {year?.changePct != null && (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    Sur 1 an
                    <InfoHint label="Variation sur 1 an" text={`Évolution du cours de clôture depuis le ${formatDate(year.from)}, fractionnements compris. Les dividendes et droits de souscription détachés ne sont pas comptés (même méthode que la variation « depuis janvier » de la BRVM) : le gain réel d'un actionnaire peut donc être plus élevé.`} />
                  </dt>
                  <dd className="text-right">
                    <Trend value={year.changePct} className="text-sm" />
                  </dd>
                </>
              )}
              {quote?.ytd_change_pct != null && (
                <>
                  <dt className="text-muted-foreground">Depuis le 1er janvier</dt>
                  <dd className="text-right">
                    <Trend value={quote.ytd_change_pct} className="text-sm" />
                  </dd>
                </>
              )}
              {quote?.per != null && (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    PER
                    <InfoHint label="PER" text="Price Earning Ratio : cours ÷ bénéfice par action, publié dans le Bulletin Officiel de la Cote. Il indique combien d'années de bénéfices le cours représente ; il se compare entre sociétés d'un même secteur." />
                  </dt>
                  <dd className="tabular text-right">{formatNumber(quote.per, 2)}</dd>
                </>
              )}
              {quote?.net_yield != null ? (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    Rendement net
                    <InfoHint label="Rendement net" text="Dernier dividende net ÷ cours, publié dans le Bulletin Officiel de la Cote. Les dividendes passés ne préjugent pas des dividendes futurs." />
                  </dt>
                  <dd className="tabular text-right">{formatPct(quote.net_yield)}</dd>
                </>
              ) : (
                <>
                  <dt className="flex items-center gap-1 text-muted-foreground">
                    Rendement historique
                    <InfoHint label="Rendement historique" text="Dernier dividende versé ÷ dernier cours connu × 100. Les dividendes passés ne préjugent pas des dividendes futurs." />
                  </dt>
                  <dd className="tabular text-right">{formatPct(historicalYield)}</dd>
                </>
              )}
              {quote?.last_dividend_net != null && (
                <>
                  <dt className="text-muted-foreground">Dernier dividende net</dt>
                  <dd className="tabular text-right">
                    {formatFCFA(quote.last_dividend_net, { decimals: 2 })}
                    {quote.last_dividend_date && <span className="block text-xs font-normal text-muted-foreground">payé le {formatDate(quote.last_dividend_date)}</span>}
                  </dd>
                </>
              )}
            </dl>
            {!isDemo && session ? (
              <BocSource session={session} className="mt-4" />
            ) : (
              source?.lastSyncAt && <p className="mt-4 text-xs text-muted-foreground">Dernière actualisation des données : {formatDateTime(source.lastSyncAt)}</p>
            )}
          </SectionCard>

          <SectionCard title="Sentiment des investisseurs" description="Avis des membres sur cette action">
            <InvestorSentiment securityId={security.id} symbol={security.symbol} counts={sentiment.counts} mine={sentiment.mine} />
          </SectionCard>

          <SectionCard title="À propos">
            <p className="text-sm leading-relaxed text-muted-foreground">{company.description || "Description non renseignée."}</p>
            {(company.head_office || company.phone || company.email) && (
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {company.head_office && <li>Siège : {company.head_office}</li>}
                {company.phone && <li>Téléphone : {company.phone}</li>}
                {company.email && (
                  <li>
                    E-mail :{" "}
                    <a href={`mailto:${company.email}`} className="break-all hover:underline">
                      {company.email}
                    </a>
                  </li>
                )}
              </ul>
            )}
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {company.website && (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold-text hover:underline">
                  Site officiel <ExternalLink className="size-3" />
                </a>
              )}
              {company.brvm_url && (
                <a href={company.brvm_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold-text hover:underline">
                  Page BRVM <ExternalLink className="size-3" />
                </a>
              )}
              <Link href={`/actualites?societe=${security.symbol}`} className="text-gold-text hover:underline">
                Toutes ses annonces
              </Link>
            </p>
          </SectionCard>

          <SectionCard title="Publications">
            {publications.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucune publication enregistrée. Les communiqués, convocations et états financiers publiés sur brvm.org apparaissent ici
                automatiquement.
              </p>
            ) : (
              <ul className="space-y-3">
                {publications.map((p) => (
                  <li key={p.id} className="flex gap-2.5">
                    <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:text-gold-text">
                          {p.title}
                        </a>
                      ) : (
                        <p className="text-sm font-medium">{p.title}</p>
                      )}
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {PUBLICATION_TYPE_LABEL[p.publication_type]} · {formatDate(p.published_on)}
                        {p.is_demo && <DemoBadge />}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {news.length > 0 && (
            <SectionCard title="Actualités liées">
              <ul className="space-y-3">
                {news.map((n) => (
                  <li key={n.id}>
                    {n.original_url ? (
                      <a href={n.original_url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:text-gold-text">
                        {n.title}
                      </a>
                    ) : (
                      <p className="text-sm font-medium">{n.title}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {n.source_name} · {formatDate(n.published_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </div>
      </div>
      <Disclaimer />
    </div>
  );
}
