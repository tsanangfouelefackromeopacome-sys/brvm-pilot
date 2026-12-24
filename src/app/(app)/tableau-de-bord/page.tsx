import type { Metadata } from "next";
import { ArrowRight, Bot, CalendarClock, GraduationCap, Lightbulb, Newspaper, FileText, Quote as QuoteIcon, Wallet } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoBadge, DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { Trend } from "@/components/common/trend";
import { AiQuickAccess } from "@/components/dashboard/ai-quick-access";
import { KpiGrid } from "@/components/dashboard/kpi-grid";
import { MarketMovers } from "@/components/dashboard/market-movers";
import { SessionRecapCard } from "@/components/dashboard/session-recap-card";
import { VideoLink } from "@/components/inspiration/video-link";
import { PushToggle } from "@/components/notifications/push-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { requireUser } from "@/lib/auth/session";
import { displayAuthor, NEWS_CATEGORY_LABEL, PUBLICATION_TYPE_LABEL } from "@/lib/content/constants";
import { expectedDividendIncome } from "@/lib/finance/dividends";
import { sharesAsOf } from "@/lib/finance/splits";
import { dailySlug } from "@/lib/market/reports";
import { buildSessionRecap } from "@/lib/market/session-recap";
import { formatDate, formatDateLong, formatFCFA, formatNumber, todayISO } from "@/lib/format";
import {
  dayNumber,
  getAcademyProgress,
  getGlossary,
  getLatestNews,
  getLatestPublications,
  getQuoteOfTheDay,
  getTipOfTheDay,
  resolveVideos,
} from "@/server/queries/content";
import { getDividendAnnouncements, getStockSplits, referencePerShare } from "@/server/queries/dividends";
import { getIndices, getLatestMarketSession, getLatestQuotes, getMarketSourceStatus, getWatchlist } from "@/server/queries/market";
import { getDividendPayments, getPortfolioOverview, toTrades } from "@/server/queries/portfolio";
import { getReport } from "@/server/queries/reports";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const { profile } = await requireUser();
  if (!profile.onboarding_completed) redirect("/bienvenue");

  const today = todayISO();
  const splitsPromise = getStockSplits();
  const [overview, quotes, allIndices, source, quote, tip, news, publications, progress, dividends, payments, watchlist, glossary, session] = await Promise.all([
    getPortfolioOverview(),
    getLatestQuotes(),
    getIndices(),
    getMarketSourceStatus(),
    getQuoteOfTheDay(today),
    getTipOfTheDay(today),
    getLatestNews(3),
    getLatestPublications(3),
    getAcademyProgress(),
    splitsPromise.then((splits) => getDividendAnnouncements(splits)),
    getDividendPayments(),
    getWatchlist(),
    getGlossary(),
    getLatestMarketSession(),
  ]);
  const indices = allIndices.filter((i) => i.position <= 3);

  const videoFor = await resolveVideos([quote?.video_id, tip?.video_id]);
  const { summary, transactions } = overview;
  const dividendsReceived = payments.reduce((s, p) => s + Number(p.net_amount), 0);

  // Marché
  const priced = quotes.filter((q) => q.changePct != null);
  const toRow = (q: (typeof quotes)[number]) => ({ symbol: q.symbol, name: q.companyName, close: q.close, changePct: q.changePct, tradedValue: q.tradedValue });
  const gainers = [...priced].filter((q) => q.changePct! > 0).sort((a, b) => b.changePct! - a.changePct!).slice(0, 5).map(toRow);
  const losers = [...priced].filter((q) => q.changePct! < 0).sort((a, b) => a.changePct! - b.changePct!).slice(0, 5).map(toRow);
  const mostTraded = [...quotes].sort((a, b) => (b.tradedValue ?? 0) - (a.tradedValue ?? 0)).slice(0, 5).map(toRow);
  const isDemo = quotes.some((q) => q.isDemo);

  // Bilan de la dernière séance (cible de la notification du soir)
  const holdings = summary.positions.filter((p) => p.quantity > 0);
  const recap = buildSessionRecap(quotes, holdings, watchlist.securityIds);
  // Bilan en image de la séance affichée (lien seulement s'il existe et qu'il est publié)
  const recapReport = recap.sessionDate && !recap.isDemo ? await getReport(dailySlug(recap.sessionDate)) : null;
  const term = glossary.length ? glossary[dayNumber(today) % glossary.length] : null;

  // Prochain dividende concernant un titre détenu (sinon prochain du marché)
  const trades = toTrades(transactions);
  const heldIds = new Set(summary.positions.filter((p) => p.quantity > 0).map((p) => p.securityId));
  const upcoming = dividends.filter((d) => d.paymentDate && d.paymentDate >= today);
  const nextHeld = upcoming.find((d) => heldIds.has(d.securityId));
  const nextDividend = nextHeld ?? upcoming[0] ?? null;
  // Actions détenues (avant détachement s'il est passé), fractionnements compris
  const nextSplits = nextDividend ? ((await splitsPromise).get(nextDividend.securityId) ?? []) : [];
  const nextShares = nextDividend && nextHeld
    ? nextDividend.exDate && nextDividend.exDate > today
      ? sharesAsOf(trades, nextDividend.securityId, nextSplits, nextDividend.exDate)
      : sharesAsOf(trades, nextDividend.securityId, nextSplits, nextDividend.exDate ?? nextDividend.paymentDate!, nextDividend.exDate ?? nextDividend.paymentDate!)
    : 0;
  const nextIncome = nextDividend && nextShares > 0 ? expectedDividendIncome(nextShares, nextDividend.amounts) : null;
  const nextEstimate = nextIncome && (nextIncome.net ?? nextIncome.gross) !== null ? { amount: (nextIncome.net ?? nextIncome.gross)!, kind: nextIncome.net !== null ? "net" : "brut" } : null;
  const nextRef = nextDividend ? referencePerShare(nextDividend.amounts) : null;

  const firstName = profile.full_name.split(" ")[0];
  const progressPct = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={formatDateLong(today)}
        title={firstName ? `Bonjour ${firstName}` : "Bonjour"}
        description="Voici l'essentiel de votre portefeuille et du marché aujourd'hui."
        actions={
          <Link href="/portefeuille?ajouter=1" className={buttonVariants({ size: "lg" })}>
            <Wallet /> Ajouter une transaction
          </Link>
        }
      />

      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}

      {transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Votre portefeuille est vide"
          description="Enregistrez vos premiers achats d'actions pour suivre automatiquement votre prix moyen, vos plus-values et vos dividendes."
          action={
            <Link href="/portefeuille?ajouter=1" className={buttonVariants()}>
              Ajouter ma première transaction
            </Link>
          }
        />
      ) : (
        <KpiGrid summary={summary} dividendsReceived={dividendsReceived} />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <SessionRecapCard
            recap={recap}
            hasHoldings={holdings.length > 0}
            term={term}
            reportHref={recapReport?.status === "publie" ? `/marche/bilans/${recapReport.slug}` : null}
            footer={<PushToggle variant="compact" />}
          />

          <div className="grid gap-3 sm:grid-cols-3">
            {indices.map((i) => (
              <div key={i.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{i.name}</p>
                  {i.isDemo && <span className="text-[10px] text-gold-text">fictif</span>}
                </div>
                <p className="tabular mt-1 text-lg font-semibold">{formatNumber(i.value, 2)}</p>
                <Trend value={i.changePct} className="text-xs" />
              </div>
            ))}
          </div>

          <SectionCard
            title="Le marché aujourd'hui"
            description={
              isDemo
                ? "Données de démonstration — cours fictifs"
                : session
                  ? `Séance du ${formatDate(session.sessionDate)} · Bulletin Officiel de la Cote de la BRVM`
                  : undefined
            }
            action={
              <Link href="/marche" className="flex items-center gap-1 text-xs text-gold-text hover:underline">
                Tout le marché <ArrowRight className="size-3" />
              </Link>
            }
          >
            <MarketMovers gainers={gainers} losers={losers} mostTraded={mostTraded} />
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SectionCard
              title="Actualités"
              action={<Link href="/actualites" className="text-xs text-gold-text hover:underline">Voir tout</Link>}
            >
              {news.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune actualité publiée.</p>
              ) : (
                <ul className="space-y-4">
                  {news.map((n) => (
                    <li key={n.id} className="flex gap-3">
                      <Newspaper className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-sm leading-snug font-medium">{n.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {NEWS_CATEGORY_LABEL[n.category]} · {n.source_name} · {formatDate(n.published_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
            <SectionCard title="Derniers communiqués" description={publications.some((p) => p.is_demo) ? "Exemples de démonstration" : undefined}>
              {publications.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun communiqué enregistré.</p>
              ) : (
                <ul className="space-y-4">
                  {publications.map((p) => {
                    const symbol = p.companies?.securities?.[0]?.symbol;
                    return (
                      <li key={p.id} className="flex gap-3">
                        <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0">
                          {symbol ? (
                            <Link href={`/marche/${symbol}`} className="text-sm leading-snug font-medium hover:text-gold-text">
                              {p.companies?.name}
                            </Link>
                          ) : (
                            <p className="text-sm font-medium">{p.companies?.name}</p>
                          )}
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {PUBLICATION_TYPE_LABEL[p.publication_type]} · {formatDate(p.published_on)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          </div>
        </div>

        <div className="space-y-6">
          <SectionCard title={<span className="flex items-center gap-2"><Bot className="size-4 text-gold-text" /> Assistant PILOT IA</span>}>
            <AiQuickAccess />
          </SectionCard>

          <section className="rounded-xl border bg-card p-5">
            <p className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-gold-text uppercase">
              <QuoteIcon className="size-3.5" /> Citation du jour
            </p>
            {quote ? (
              <figure className="mt-3">
                <blockquote className="text-[15px] leading-relaxed font-medium">« {quote.text} »</blockquote>
                <figcaption className="mt-2 text-xs text-muted-foreground">— {displayAuthor(quote) ?? "Auteur non attribué"}</figcaption>
                <VideoLink video={videoFor(quote.video_id, { fallback: true })} className="mt-3" compact />
              </figure>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Aucune citation disponible.</p>
            )}
            <Link href="/inspiration" className="mt-4 inline-flex items-center gap-1 text-xs text-gold-text hover:underline">
              BRVM Inspiration <ArrowRight className="size-3" />
            </Link>
          </section>

          {tip && (
            <section className="rounded-xl border bg-card p-5">
              <p className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-gold-text uppercase">
                <Lightbulb className="size-3.5" /> Conseil du jour
              </p>
              <h3 className="mt-3 text-sm font-semibold">{tip.title}</h3>
              <p className="mt-1.5 line-clamp-4 text-sm leading-relaxed text-muted-foreground">{tip.body}</p>
              <VideoLink video={videoFor(tip.video_id)} className="mt-3" compact />
            </section>
          )}

          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-gold-text uppercase">
                <CalendarClock className="size-3.5" /> Prochain dividende
              </p>
              {nextDividend?.sourceType === "demo" && <DemoBadge />}
            </div>
            {nextDividend ? (
              <div className="mt-3">
                <Link href={`/marche/${nextDividend.symbol}`} className="font-semibold hover:text-gold-text">
                  {nextDividend.symbol} · {nextDividend.companyName}
                </Link>
                <p className="tabular mt-1 text-sm text-muted-foreground">
                  {nextRef !== null ? `${formatFCFA(nextRef, { decimals: 2 })} ${nextDividend.amounts.net !== null ? "net" : "brut"} / action` : (nextDividend.amountNote ?? "Montant : voir l'avis")} · paiement le {formatDate(nextDividend.paymentDate)}
                </p>
                {nextEstimate ? (
                  <p className="tabular mt-2 text-sm">
                    Pour vos {nextShares} actions : <strong className="text-gold-text">{formatFCFA(nextEstimate.amount, { decimals: 2 })}</strong> {nextEstimate.kind}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">{nextShares > 0 ? "Montant annoncé hors FCFA : voir l'avis officiel." : "Vous ne détenez pas ce titre."}</p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Aucun dividende à venir enregistré.</p>
            )}
            <Link href="/dividendes" className="mt-4 inline-flex items-center gap-1 text-xs text-gold-text hover:underline">
              Calendrier des dividendes <ArrowRight className="size-3" />
            </Link>
          </section>

          <section className="rounded-xl border bg-card p-5">
            <p className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-gold-text uppercase">
              <GraduationCap className="size-3.5" /> Progression Académie
            </p>
            <p className="tabular mt-3 text-sm">
              <strong>{progress.completed}</strong> leçon(s) terminée(s) sur {progress.total}
            </p>
            <Progress value={progressPct} className="mt-2" aria-label={`Progression : ${progressPct} %`} />
            <Link href="/academie" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-4" })}>
              {progress.completed > 0 ? "Continuer à apprendre" : "Commencer un cours"}
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
