import type { Metadata } from "next";
import { BellRing, CalendarClock, CalendarPlus, Coins, ExternalLink, HandCoins, Percent } from "lucide-react";
import Link from "next/link";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { AddPaymentButton, DeletePaymentButton } from "@/components/dividends/dividend-actions";
import { DividendHistoryTable, type HistoryRow } from "@/components/dividends/dividend-history";
import { MarketDividendCalendar, type CalendarRow } from "@/components/dividends/market-calendar";
import { SectorYieldsTable } from "@/components/dividends/sector-yields";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { dividendYield, expectedDividendIncome, receivedYield, yieldOnCost } from "@/lib/finance/dividends";
import { sharesAsOf } from "@/lib/finance/splits";
import { formatDate, formatFCFA, formatNumber, formatPct, todayISO } from "@/lib/format";
import { sectorYields } from "@/lib/market/sector-yields";
import { parseNotificationPreferences } from "@/lib/validation/profile";
import {
  DIVIDEND_STATUS_LABEL,
  SOURCE_TYPE_LABEL,
  currentSharePerShare,
  getDividendAnnouncements,
  getStockSplits,
  referencePerShare,
  type DividendAnnouncement,
} from "@/server/queries/dividends";
import { getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";
import { getDividendPayments, getPortfolioOverview, getPortfolios, toTrades } from "@/server/queries/portfolio";

export const metadata: Metadata = { title: "Dividendes" };

export default async function DividendsPage() {
  const { profile } = await requireUser();
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const splitsPromise = getStockSplits();
  const [announcements, splitsBySecurity, overview, payments, quotes, portfolios, source] = await Promise.all([
    splitsPromise.then((splits) => getDividendAnnouncements(splits)),
    splitsPromise,
    getPortfolioOverview(),
    getDividendPayments(),
    getLatestQuotes(),
    getPortfolios(),
    getMarketSourceStatus(),
  ]);
  const prefs = parseNotificationPreferences(profile.notification_preferences);
  const trades = toTrades(overview.transactions);
  const positions = new Map(overview.summary.positions.map((p) => [p.securityId, p]));
  const priceById = new Map(quotes.map((q) => [q.securityId, q.close]));
  const defaultPortfolioId = portfolios.find((p) => p.is_default)?.id ?? portfolios[0]?.id ?? null;
  const securities = quotes.map((q) => ({ id: q.securityId, symbol: q.symbol, name: q.companyName }));

  /**
   * Actions détenues ouvrant droit au dividende : celles détenues la veille du détachement, exprimées
   * à cette date (une opération saisie avant un fractionnement est convertie : 28 Sonatel achetées
   * en 2025 = 280 actions après le 10 pour 1 du 26/10/2026).
   */
  const splitsOf = (securityId: string) => splitsBySecurity.get(securityId) ?? [];
  const eligibleShares = (securityId: string, exDate: string | null) => {
    if (exDate && exDate <= today) return sharesAsOf(trades, securityId, splitsOf(securityId), exDate, exDate);
    return sharesAsOf(trades, securityId, splitsOf(securityId), exDate ?? today);
  };

  const upcomingAll = announcements.filter((d) => (d.paymentDate ?? d.exDate ?? "") >= today);
  const pastAll = announcements.filter((d) => !upcomingAll.includes(d)).sort((a, b) => ((b.paymentDate ?? "") > (a.paymentDate ?? "") ? 1 : -1));

  // Dividendes à venir sur mes titres : revenu net (montant publié par la BRVM) et brut quand il est connu
  const myUpcoming = upcomingAll
    .map((d) => {
      const shares = eligibleShares(d.securityId, d.exDate);
      const pos = positions.get(d.securityId);
      const ref = referencePerShare(d.amounts);
      return { d, shares, income: expectedDividendIncome(shares, d.amounts), yoc: pos && pos.averageCost > 0 && ref !== null ? yieldOnCost(ref, pos.averageCost) : null };
    })
    .filter((x) => x.shares > 0);
  const estimatedUpcoming = myUpcoming.reduce((s, x) => s + (x.income.net ?? x.income.gross ?? 0), 0);
  const upcomingAllNet = myUpcoming.every((x) => x.income.net !== null);

  // Titres détenus sans annonce à venir : rappel du dernier dividende versé (projection non garantie)
  const announcedIds = new Set(upcomingAll.map((d) => d.securityId));
  const lastPaidBySecurity = new Map<string, DividendAnnouncement>();
  for (const d of pastAll) if (d.status === "verse" && !lastPaidBySecurity.has(d.securityId) && referencePerShare(d.amounts) !== null) lastPaidBySecurity.set(d.securityId, d);
  const withoutAnnouncement = overview.summary.positions
    .filter((p) => p.quantity > 0 && !announcedIds.has(p.securityId))
    .map((p) => ({
      p,
      symbol: overview.meta[p.securityId]?.symbol ?? "?",
      last: lastPaidBySecurity.get(p.securityId) ?? null,
      // Nombre d'actions aujourd'hui, fractionnements compris
      shares: sharesAsOf(trades, p.securityId, splitsOf(p.securityId), today),
    }))
    .sort((a, b) => (a.last ? 0 : 1) - (b.last ? 0 : 1));
  const daysUntil = (iso: string | null) => (iso ? Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null);

  // Dividendes versés sur des titres détenus au détachement, pas encore enregistrés
  const recordedIds = new Set(payments.map((p) => p.dividend_id).filter(Boolean));
  const toRecord = announcements
    .filter((d) => d.paymentDate && d.paymentDate <= today && !recordedIds.has(d.id))
    // Date de détachement inconnue (anciens dividendes) : actions détenues avant le paiement, jamais celles d'aujourd'hui
    .map((d) => ({ d, shares: eligibleShares(d.securityId, d.exDate ?? d.paymentDate) }))
    .filter((x) => x.shares > 0);

  const totalNet = payments.reduce((s, p) => s + Number(p.net_amount), 0);
  const yearNet = payments.filter((p) => p.payment_date.startsWith(String(year))).reduce((s, p) => s + Number(p.net_amount), 0);
  const perceived = receivedYield(totalNet, overview.summary.totalBought);

  const toRow = (d: (typeof announcements)[number]): CalendarRow => ({
    id: d.id,
    symbol: d.symbol,
    companyName: d.companyName,
    fiscalYear: d.fiscalYear,
    gross: d.amounts.gross,
    net: d.amounts.net,
    rate: d.amounts.rate,
    amountNote: d.amountNote,
    exDate: d.exDate,
    paymentDate: d.paymentDate,
    status: d.status,
    statusLabel: DIVIDEND_STATUS_LABEL[d.status],
    sourceType: d.sourceType,
    sourceLabel: d.sourceType === "demo" ? "Démo (fictif)" : SOURCE_TYPE_LABEL[d.sourceType],
    sourceUrl: d.sourceUrl,
    yieldPct: (() => {
      const ref = currentSharePerShare(d);
      return ref === null ? null : dividendYield(ref, priceById.get(d.securityId) ?? 0);
    })(),
    split: d.split && currentSharePerShare(d) !== null ? { perCurrentShare: currentSharePerShare(d)!, label: d.split.label } : null,
    held: (positions.get(d.securityId)?.quantity ?? 0) > 0,
  });
  const hasDemo = announcements.some((d) => d.sourceType === "demo");

  // Historique par société : les 4 derniers exercices, rendement sur le dernier cours connu
  const latestYear = Math.max(0, ...announcements.filter((d) => referencePerShare(d.amounts) !== null).map((d) => d.fiscalYear));
  const historyYears = latestYear ? [latestYear - 3, latestYear - 2, latestYear - 1, latestYear] : [];
  const historyBySecurity = new Map<string, HistoryRow>();
  for (const d of announcements) {
    const ref = referencePerShare(d.amounts);
    if (ref === null || !historyYears.includes(d.fiscalYear)) continue;
    const price = priceById.get(d.securityId) ?? null;
    const row = historyBySecurity.get(d.securityId) ?? {
      securityId: d.securityId,
      symbol: d.symbol,
      companyName: d.companyName,
      held: (positions.get(d.securityId)?.quantity ?? 0) > 0,
      price,
      years: {},
    };
    const current = currentSharePerShare(d) ?? ref;
    row.years[d.fiscalYear] = {
      amount: current,
      kind: d.amounts.net !== null ? "net" : "brut",
      yieldPct: price ? dividendYield(current, price) : null,
      ...(d.split ? { split: { published: ref, label: d.split.label } } : {}),
    };
    historyBySecurity.set(d.securityId, row);
  }
  const historyRows = [...historyBySecurity.values()];
  const priceDate = quotes.reduce<string | null>((m, q) => (q.priceDate && (!m || q.priceDate > m) ? q.priceDate : m), null);
  const officialCount = announcements.filter((d) => d.sourceType === "source_verifiee").length;
  const realQuotes = quotes.filter((q) => !q.isDemo);
  const yieldsBySector = priceDate && realQuotes.length ? sectorYields(realQuotes, priceDate) : null;
  const hasUpcomingDates = upcomingAll.some((d) => d.sourceType !== "demo" && ((d.exDate ?? "") >= today || (d.paymentDate ?? "") >= today));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dividendes"
        description="Calendrier des dividendes, estimation de vos revenus et suivi des dividendes réellement perçus."
        actions={<AddPaymentButton securities={securities} defaultPortfolioId={defaultPortfolioId} />}
      />
      {hasDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Dividendes perçus" value={formatFCFA(totalNet)} sub="Total net enregistré" icon={HandCoins} tone="gold" hint="Somme des montants nets que vous avez saisis à partir de vos relevés SGI." />
        <StatCard label={`Perçus en ${year}`} value={formatFCFA(yearNet)} sub="Montants nets" icon={Coins} />
        <StatCard
          label="Revenus à venir (estimés)"
          value={formatFCFA(estimatedUpcoming)}
          sub={upcomingAllNet ? "Net, sur vos titres" : "Net (ou brut si le net est inconnu)"}
          icon={CalendarClock}
          hint="Actions détenues × dividende net par action annoncé par la BRVM (après IRVM). Quand seul le brut est connu, il est utilisé. Non garanti tant que le paiement n'a pas eu lieu."
        />
        <StatCard
          label="Rendement perçu"
          value={formatPct(perceived)}
          sub="Dividendes nets ÷ total investi"
          icon={Percent}
          hint="Dividendes nets réellement encaissés ÷ montant total de vos achats (frais inclus). À ne pas confondre avec le rendement historique d'une action."
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <SectionCard className="xl:col-span-2" title="À venir sur vos titres" description="Dividendes annoncés par la BRVM sur les actions que vous détenez, calculés sur votre nombre d'actions">
          {myUpcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun dividende annoncé pour le moment sur les titres que vous détenez.</p>
          ) : (
            <div className="relative -mx-1 overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-1 py-2 text-left font-medium">Titre</th>
                    <th className="px-1 py-2 text-right font-medium">Par action</th>
                    <th className="px-1 py-2 text-right font-medium">Actions</th>
                    <th className="px-1 py-2 text-right font-medium">Vous recevrez</th>
                    <th className="px-1 py-2 text-right font-medium">Sur PMP</th>
                    <th className="px-1 py-2 text-left font-medium">Détachement</th>
                    <th className="px-1 py-2 text-left font-medium">Paiement</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {myUpcoming.map(({ d, shares, income, yoc }) => {
                    const exIn = daysUntil(d.exDate);
                    return (
                      <tr key={d.id} className="align-top">
                        <td className="px-1 py-2.5">
                          <Link href={`/marche/${d.symbol}`} className="font-semibold hover:text-gold-text">
                            {d.symbol}
                          </Link>
                          <span className="ml-2 text-xs text-muted-foreground">
                            exercice {d.fiscalYear} · {DIVIDEND_STATUS_LABEL[d.status]}
                            {d.sourceType === "demo" && " · fictif"}
                          </span>
                          {d.sourceUrl && d.sourceType === "source_verifiee" && (
                            <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1 text-xs text-gold-text hover:underline">
                              Avis officiel BRVM <ExternalLink className="size-3" aria-hidden />
                            </a>
                          )}
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">
                          <PerShare amounts={d.amounts} note={d.amountNote} />
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">{formatNumber(shares)}</td>
                        <td className="tabular px-1 py-2.5 text-right whitespace-nowrap">
                          {income.net !== null ? (
                            <>
                              <span className="font-semibold text-gold-text">{formatFCFA(income.net, { decimals: 2 })}</span>
                              <span className="block text-xs text-muted-foreground">net{income.gross !== null && ` · brut ${formatFCFA(income.gross, { decimals: 2 })}`}</span>
                            </>
                          ) : income.gross !== null ? (
                            <>
                              <span className="font-semibold text-gold-text">{formatFCFA(income.gross, { decimals: 2 })}</span>
                              <span className="block text-xs text-muted-foreground">brut, avant IRVM</span>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">Montant en devise : voir l&apos;avis</span>
                          )}
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">{formatPct(yoc)}</td>
                        <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">
                          {formatDate(d.exDate)}
                          {exIn !== null && exIn > 0 && <span className="block text-xs">dans {exIn} j</span>}
                        </td>
                        <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(d.paymentDate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Pour toucher un dividende, il faut détenir l&apos;action au plus tard la veille de la date de détachement (date ex-dividende). Le montant net est celui publié par la BRVM, après IRVM (impôt sur le revenu des valeurs mobilières) ; votre SGI peut appliquer un taux différent selon votre situation (personne physique ou morale).
              </p>
            </div>
          )}
          {withoutAnnouncement.length > 0 && (
            <div className="mt-5 border-t pt-4">
              <p className="text-sm font-medium">Vos autres titres : pas encore d&apos;annonce</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Rappel du dernier dividende versé. Si la société reconduisait le même montant (rien ne le garantit), voici ce que vous toucheriez.</p>
              <ul className="mt-3 divide-y text-sm">
                {withoutAnnouncement.slice(0, 12).map(({ p, symbol, last, shares }) => {
                  const ref = last ? referencePerShare(last.amounts) : null;
                  const current = last ? currentSharePerShare(last) : null;
                  return (
                    <li key={p.securityId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
                      <span>
                        <Link href={`/marche/${symbol}`} className="font-semibold hover:text-gold-text">
                          {symbol}
                        </Link>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {formatNumber(shares)} actions
                          {shares !== p.quantity && `, fractionnement compris (${formatNumber(p.quantity)} saisies)`}
                        </span>
                      </span>
                      {last && ref !== null && current !== null ? (
                        <span className="tabular text-xs text-muted-foreground">
                          Dernier : {formatFCFA(ref, { decimals: 2 })} {last.amounts.net !== null ? "net" : "brut"} / action (exercice {last.fiscalYear}, payé le {formatDate(last.paymentDate)})
                          {last.split && `, soit ${formatFCFA(current, { decimals: 2 })} par action actuelle (fractionnement ${last.split.label})`} →{" "}
                          <strong className="text-foreground">{formatFCFA(Math.floor(shares) * current, { decimals: 2 })}</strong> si reconduit
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Aucun dividende enregistré pour ce titre</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </SectionCard>

        <div className="space-y-6">
          <SectionCard title="À enregistrer" description="Dividendes versés sur des titres que vous déteniez">
            {toRecord.length === 0 ? (
              <p className="text-sm text-muted-foreground">Rien à enregistrer pour le moment.</p>
            ) : (
              <ul className="space-y-3">
                {toRecord.slice(0, 6).map(({ d, shares }) => (
                  <li key={d.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">
                        {d.symbol} · exercice {d.fiscalYear}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(shares)} × <PerShare amounts={d.amounts} note={d.amountNote} inline /> · payé le {formatDate(d.paymentDate)}
                      </p>
                    </div>
                    <AddPaymentButton
                      variant="outline"
                      label="Saisir"
                      securities={securities}
                      defaultPortfolioId={defaultPortfolioId}
                      prefill={paymentPrefill(d, shares)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <section className="rounded-xl border bg-card p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <BellRing className="size-4 text-gold-text" aria-hidden /> Alertes dividendes
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {prefs.alertes_dividendes
                ? "Activées : vous recevez une notification lorsqu'un dividende est annoncé ou approche sur un titre que vous détenez."
                : "Désactivées : vous ne recevez pas de notification sur les dividendes de vos titres."}
            </p>
            <Link href="/profil#notifications" className="mt-3 inline-block text-xs text-gold-text hover:underline">
              Modifier mes préférences
            </Link>
          </section>
        </div>
      </div>

      <SectionCard title="Mes dividendes perçus" description="Historique de vos encaissements (saisie manuelle)">
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun dividende enregistré. Utilisez « Enregistrer un dividende perçu » après réception de votre relevé SGI.</p>
        ) : (
          <div className="relative -mx-1 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="px-1 py-2 text-left font-medium">Date</th>
                  <th className="px-1 py-2 text-left font-medium">Titre</th>
                  <th className="px-1 py-2 text-right font-medium">Actions</th>
                  <th className="px-1 py-2 text-right font-medium">Brut</th>
                  <th className="px-1 py-2 text-right font-medium">Retenue</th>
                  <th className="px-1 py-2 text-right font-medium">Net perçu</th>
                  <th className="px-1 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-1 py-2.5 whitespace-nowrap">{formatDate(p.payment_date)}</td>
                    <td className="px-1 py-2.5 font-medium">{p.securities?.symbol}</td>
                    <td className="tabular px-1 py-2.5 text-right">{formatNumber(p.shares_held)}</td>
                    <td className="tabular px-1 py-2.5 text-right">{formatFCFA(Number(p.gross_amount), { decimals: 2 })}</td>
                    <td className="tabular px-1 py-2.5 text-right text-muted-foreground">{formatFCFA(Number(p.withholding_tax), { decimals: 2 })}</td>
                    <td className="tabular px-1 py-2.5 text-right font-semibold">{formatFCFA(Number(p.net_amount), { decimals: 2 })}</td>
                    <td className="px-1 py-1.5 text-right">
                      <DeletePaymentButton id={p.id} label={`le dividende ${p.securities?.symbol} du ${formatDate(p.payment_date)}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Calendrier des dividendes du marché"
        description="Toutes les sociétés cotées : montants annoncés, dates de détachement et de paiement, avis officiels de la BRVM"
      >
        {announcements.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Aucun dividende enregistré" description="Les annonces de dividendes apparaîtront ici dès leur publication par la BRVM." />
        ) : (
          <>
            {hasUpcomingDates && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3 text-sm">
                <CalendarPlus className="size-4 text-gold-text" aria-hidden />
                <span className="mr-1">Ajouter les dates de détachement et de paiement à votre agenda :</span>
                <a href="/api/dividendes/agenda" download className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Tous les dividendes à venir
                </a>
                <a href="/api/dividendes/agenda?portee=mes-titres" download className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Seulement mes titres
                </a>
                <span className="w-full text-xs text-muted-foreground">
                  Fichier .ics à ouvrir avec Google Agenda, Outlook ou Calendrier. Il contient les dates connues aujourd&apos;hui : téléchargez-le de nouveau pour les
                  nouvelles annonces.
                </span>
              </div>
            )}
            <MarketDividendCalendar upcoming={upcomingAll.map(toRow)} past={pastAll.map(toRow)} />
          </>
        )}
        {officialCount > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Source : avis officiels de paiement de dividendes publiés par la BRVM (brvm.org › Annonces émetteurs › Évènements sur valeurs). Mis à jour plusieurs fois par jour.
          </p>
        )}
      </SectionCard>

      {yieldsBySector && yieldsBySector.market.counted > 0 && (
        <SectionCard title="Rendement net par secteur" description={`D'après le rendement net de chaque action publié dans le Bulletin Officiel de la Cote du ${formatDate(priceDate)}`}>
          <SectorYieldsTable sectors={yieldsBySector.sectors} market={yieldsBySector.market} high={yieldsBySector.high} />
        </SectionCard>
      )}

      <SectionCard
        title="Historique des dividendes par société"
        description={historyYears.length ? `Exercices ${historyYears[0]} à ${historyYears[historyYears.length - 1]} : dividende par action, rendement et évolution` : "Dividende par action, rendement et évolution"}
      >
        <DividendHistoryTable rows={historyRows} years={historyYears} priceDate={priceDate} />
      </SectionCard>

      <section aria-labelledby="comprendre-dividendes" className="rounded-xl border bg-muted/20 p-4 text-xs leading-relaxed text-muted-foreground">
        <h2 id="comprendre-dividendes" className="text-sm font-semibold text-foreground">
          Comprendre les dividendes à la BRVM
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <p>
            <strong className="text-foreground">Date ex-dividende (détachement)</strong> — à partir de ce jour, l&apos;action se négocie sans le dividende. Pour le toucher, il faut
            détenir l&apos;action au plus tard la veille. Le cours baisse souvent d&apos;environ le montant du dividende ce jour-là.
          </p>
          <p>
            <strong className="text-foreground">Fermeture des registres et paiement</strong> — la société arrête la liste des actionnaires (date de fermeture des registres), puis verse le
            dividende à la date de paiement, sur votre compte titres auprès de votre SGI.
          </p>
          <p>
            <strong className="text-foreground">Brut, net et IRVM</strong> — le dividende brut est décidé par l&apos;assemblée générale. L&apos;IRVM (impôt sur le revenu des valeurs
            mobilières) est retenu à la source : net = brut − IRVM. Son taux dépend du pays de la société et de votre statut (personne physique ou morale).
          </p>
          <p>
            <strong className="text-foreground">Rendement historique</strong> — dividende par action versé ÷ cours de référence × 100. Il décrit le passé et sert à comparer les sociétés.
          </p>
          <p>
            <strong className="text-foreground">Rendement estimé</strong> — dividende annoncé ÷ cours actuel. C&apos;est une projection, jamais une garantie : une société peut réduire ou
            supprimer son dividende.
          </p>
          <p>
            <strong className="text-foreground">Rendement perçu</strong> — dividendes nets réellement encaissés ÷ montant investi. Il reflète votre situation réelle.
          </p>
        </div>
      </section>
      <Disclaimer />
    </div>
  );
}

/** Montant par action : net (publié par la BRVM), brut et taux d'IRVM quand ils sont connus. */
function PerShare({ amounts, note, inline = false }: { amounts: DividendAnnouncement["amounts"]; note: string | null; inline?: boolean }) {
  if (amounts.net === null && amounts.gross === null) return <span className="text-xs text-muted-foreground">{note ?? "—"}</span>;
  const main = amounts.net ?? amounts.gross!;
  const mainLabel = amounts.net !== null ? "net" : "brut";
  const details = [
    amounts.net !== null && amounts.gross !== null ? `brut ${formatFCFA(amounts.gross, { decimals: 2 })}` : null,
    amounts.rate !== null ? `IRVM ${formatPct(amounts.rate)}` : null,
  ].filter(Boolean);
  if (inline) return <>{formatFCFA(main, { decimals: 2 })} {mainLabel}</>;
  return (
    <>
      <span className="font-medium">{formatFCFA(main, { decimals: 2 })}</span> <span className="text-xs text-muted-foreground">{mainLabel}</span>
      {details.length > 0 && <span className="block text-xs text-muted-foreground">{details.join(" · ")}{amounts.derived && " (calculé)"}</span>}
    </>
  );
}

/** Pré-remplissage de la saisie d'un dividende perçu, d'après l'annonce officielle. */
function paymentPrefill(d: DividendAnnouncement, shares: number) {
  const income = expectedDividendIncome(shares, d.amounts);
  const base = { securityId: d.securityId, dividendId: d.id, paymentDate: d.paymentDate ?? undefined, sharesHeld: shares };
  if (income.gross !== null && income.net !== null) {
    return {
      ...base,
      grossAmount: income.gross,
      withholdingTax: Math.round((income.gross - income.net) * 100) / 100,
      netAmount: income.net,
      label: `Pré-rempli d'après l'annonce : ${formatNumber(shares)} actions × ${formatFCFA(d.amounts.gross!, { decimals: 2 })} brut (net ${formatFCFA(d.amounts.net!, { decimals: 2 })}). Vérifiez avec le relevé de votre SGI.`,
    };
  }
  if (income.net !== null) {
    return {
      ...base,
      grossAmount: income.net,
      netAmount: income.net,
      label: `Montant net pré-rempli : ${formatNumber(shares)} actions × ${formatFCFA(d.amounts.net!, { decimals: 2 })} net (annonce BRVM). Renseignez le brut et la retenue (IRVM) indiqués sur le relevé de votre SGI.`,
    };
  }
  return {
    ...base,
    grossAmount: income.gross ?? undefined,
    label: d.amountNote
      ? `Montant annoncé : ${d.amountNote}. Saisissez les montants en FCFA indiqués sur le relevé de votre SGI.`
      : `Montant brut pré-rempli. Corrigez la retenue et le net d'après le relevé de votre SGI.`,
  };
}
