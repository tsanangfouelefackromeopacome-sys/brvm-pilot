import type { Metadata } from "next";
import { BellRing, CalendarClock, Coins, HandCoins, Percent } from "lucide-react";
import Link from "next/link";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { AddPaymentButton, DeletePaymentButton } from "@/components/dividends/dividend-actions";
import { MarketDividendCalendar, type CalendarRow } from "@/components/dividends/market-calendar";
import { requireUser } from "@/lib/auth/session";
import { dividendYield, estimateDividendIncome, receivedYield, yieldOnCost } from "@/lib/finance/dividends";
import { quantityHeldBefore } from "@/lib/finance/portfolio";
import { formatDate, formatFCFA, formatNumber, formatPct, todayISO } from "@/lib/format";
import { parseNotificationPreferences } from "@/lib/validation/profile";
import { DIVIDEND_STATUS_LABEL, SOURCE_TYPE_LABEL, getDividendAnnouncements } from "@/server/queries/dividends";
import { getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";
import { getDividendPayments, getPortfolioOverview, getPortfolios, toTrades } from "@/server/queries/portfolio";

export const metadata: Metadata = { title: "Dividendes" };

export default async function DividendsPage() {
  const { profile } = await requireUser();
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const [announcements, overview, payments, quotes, portfolios, source] = await Promise.all([
    getDividendAnnouncements(),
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

  /** Actions détenues ouvrant droit au dividende : celles détenues la veille du détachement. */
  const eligibleShares = (securityId: string, exDate: string | null) => {
    if (exDate && exDate <= today) return quantityHeldBefore(trades, securityId, exDate);
    return positions.get(securityId)?.quantity ?? 0;
  };

  const upcomingAll = announcements.filter((d) => (d.paymentDate ?? d.exDate ?? "") >= today);
  const pastAll = announcements.filter((d) => !upcomingAll.includes(d)).sort((a, b) => ((b.paymentDate ?? "") > (a.paymentDate ?? "") ? 1 : -1));

  // Dividendes à venir sur mes titres, avec estimation du revenu brut
  const myUpcoming = upcomingAll
    .map((d) => {
      const shares = eligibleShares(d.securityId, d.exDate);
      const pos = positions.get(d.securityId);
      return { d, shares, estimate: estimateDividendIncome(shares, d.amountPerShare), yoc: pos && pos.averageCost > 0 ? yieldOnCost(d.amountPerShare, pos.averageCost) : null };
    })
    .filter((x) => x.shares > 0);
  const estimatedUpcoming = myUpcoming.reduce((s, x) => s + x.estimate.gross, 0);

  // Dividendes versés sur des titres détenus au détachement, pas encore enregistrés
  const recordedIds = new Set(payments.map((p) => p.dividend_id).filter(Boolean));
  const toRecord = announcements
    .filter((d) => d.paymentDate && d.paymentDate <= today && !recordedIds.has(d.id))
    .map((d) => ({ d, shares: eligibleShares(d.securityId, d.exDate) }))
    .filter((x) => x.shares > 0);

  const totalNet = payments.reduce((s, p) => s + Number(p.net_amount), 0);
  const yearNet = payments.filter((p) => p.payment_date.startsWith(String(year))).reduce((s, p) => s + Number(p.net_amount), 0);
  const perceived = receivedYield(totalNet, overview.summary.totalBought);

  const toRow = (d: (typeof announcements)[number]): CalendarRow => ({
    id: d.id,
    symbol: d.symbol,
    companyName: d.companyName,
    fiscalYear: d.fiscalYear,
    amountPerShare: d.amountPerShare,
    exDate: d.exDate,
    paymentDate: d.paymentDate,
    status: d.status,
    statusLabel: DIVIDEND_STATUS_LABEL[d.status],
    sourceType: d.sourceType,
    sourceLabel: d.sourceType === "demo" ? "Démo (fictif)" : SOURCE_TYPE_LABEL[d.sourceType],
    sourceUrl: d.sourceUrl,
    yieldPct: dividendYield(d.amountPerShare, priceById.get(d.securityId) ?? 0),
    held: (positions.get(d.securityId)?.quantity ?? 0) > 0,
  });
  const hasDemo = announcements.some((d) => d.sourceType === "demo");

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
          sub="Brut, sur vos titres"
          icon={CalendarClock}
          hint="Estimation = actions détenues × dividende par action annoncé ou estimé. Montant brut avant retenue à la source. Non garanti."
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
        <SectionCard className="xl:col-span-2" title="À venir sur vos titres" description="Revenus estimés à partir des dividendes annoncés ou estimés">
          {myUpcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun dividende à venir sur les titres que vous détenez.</p>
          ) : (
            <div className="relative -mx-1 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-1 py-2 text-left font-medium">Titre</th>
                    <th className="px-1 py-2 text-right font-medium">DPA</th>
                    <th className="px-1 py-2 text-right font-medium">Actions</th>
                    <th className="px-1 py-2 text-right font-medium">Revenu brut estimé</th>
                    <th className="px-1 py-2 text-right font-medium">Sur PMP</th>
                    <th className="px-1 py-2 text-left font-medium">Détachement</th>
                    <th className="px-1 py-2 text-left font-medium">Paiement</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {myUpcoming.map(({ d, shares, estimate, yoc }) => (
                    <tr key={d.id}>
                      <td className="px-1 py-2.5">
                        <Link href={`/marche/${d.symbol}`} className="font-semibold hover:text-gold-text">
                          {d.symbol}
                        </Link>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {DIVIDEND_STATUS_LABEL[d.status]}
                          {d.sourceType === "demo" && " · fictif"}
                        </span>
                      </td>
                      <td className="tabular px-1 py-2.5 text-right">{formatFCFA(d.amountPerShare)}</td>
                      <td className="tabular px-1 py-2.5 text-right">{formatNumber(shares)}</td>
                      <td className="tabular px-1 py-2.5 text-right font-semibold text-gold-text">{formatFCFA(estimate.gross)}</td>
                      <td className="tabular px-1 py-2.5 text-right">{formatPct(yoc)}</td>
                      <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(d.exDate)}</td>
                      <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(d.paymentDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Pour toucher un dividende, il faut détenir l'action la veille de la date de détachement. Montants bruts, avant retenue à la source (variable selon le pays de la société).
              </p>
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
                        {formatNumber(shares)} × {formatFCFA(d.amountPerShare)} · payé le {formatDate(d.paymentDate)}
                      </p>
                    </div>
                    <AddPaymentButton
                      variant="outline"
                      label="Saisir"
                      securities={securities}
                      defaultPortfolioId={defaultPortfolioId}
                      prefill={{
                        securityId: d.securityId,
                        dividendId: d.id,
                        paymentDate: d.paymentDate ?? undefined,
                        sharesHeld: shares,
                        grossAmount: estimateDividendIncome(shares, d.amountPerShare).gross,
                        label: `Montant brut pré-rempli : ${formatNumber(shares)} actions × ${formatFCFA(d.amountPerShare)}. Corrigez la retenue et le net d'après le relevé de votre SGI.`,
                      }}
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

      <SectionCard title="Calendrier des dividendes du marché">
        {announcements.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Aucun dividende enregistré" description="Les annonces de dividendes apparaîtront ici dès leur publication." />
        ) : (
          <MarketDividendCalendar upcoming={upcomingAll.map(toRow)} past={pastAll.map(toRow)} />
        )}
      </SectionCard>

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

      <section className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-xs leading-relaxed text-muted-foreground md:grid-cols-3">
        <p>
          <strong className="text-foreground">Rendement historique</strong> — dividende par action versé ÷ cours de référence × 100. Il décrit le passé.
        </p>
        <p>
          <strong className="text-foreground">Rendement estimé</strong> — dividende annoncé ou estimé ÷ cours de référence. C'est une projection, jamais une garantie.
        </p>
        <p>
          <strong className="text-foreground">Rendement perçu</strong> — dividendes nets réellement encaissés ÷ montant investi. Il reflète votre situation réelle.
        </p>
      </section>
      <Disclaimer />
    </div>
  );
}
