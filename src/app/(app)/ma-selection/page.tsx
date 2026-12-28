import type { Metadata } from "next";
import { ArrowRight, Bot, Info, Layers, Star, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { Trend } from "@/components/common/trend";
import { BocSource } from "@/components/market/boc-source";
import { PriceAlertButton } from "@/components/market/price-alert-button";
import { PriceAlertList } from "@/components/market/price-alert-list";
import { WatchButton } from "@/components/market/watch-button";
import { CompanyPicker } from "@/components/selection/company-picker";
import { SectorPicker } from "@/components/selection/sector-picker";
import { buttonVariants } from "@/components/ui/button";
import { getAiProvider } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth/session";
import { formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { analyzeSelection, type SectorStats } from "@/lib/market/selection";
import { getPriceAlerts } from "@/server/queries/alerts";
import { getYearChanges } from "@/server/queries/history";
import { getLatestMarketSession, getLatestQuotes, getMarketSourceStatus, getWatchedSectors, getWatchlist } from "@/server/queries/market";

export const metadata: Metadata = { title: "Ma sélection" };

const LEVELS: Record<string, string> = { debutant: "débutant", intermediaire: "intermédiaire", avance: "avancé" };

const per = (v: number | null) => (v == null ? "—" : formatNumber(v, 2));

export default async function MySelectionPage() {
  const { profile } = await requireUser();
  const [quotes, watchlist, watchedSectors, session, source, year, alerts] = await Promise.all([
    getLatestQuotes(),
    getWatchlist(),
    getWatchedSectors(),
    getLatestMarketSession(),
    getMarketSourceStatus(),
    getYearChanges(),
    getPriceAlerts(),
  ]);
  const analysis = analyzeSelection(quotes, watchlist.securityIds, watchedSectors, profile.investor_level);
  const { stocks, summary, market, sectors, notes } = analysis;
  const followedIds = [...watchlist.securityIds];
  const isDemo = quotes.some((q) => q.isDemo) || Boolean(source?.isDemo);
  const sectorChoices = [...new Set(quotes.map((q) => q.sector))]
    .sort((a, b) => a.localeCompare(b, "fr"))
    .map((name) => ({ name, count: quotes.filter((q) => q.sector === name).length }));
  const companies = quotes.map((q) => ({ securityId: q.securityId, symbol: q.symbol, name: q.companyName, sector: q.sector }));
  const empty = stocks.length === 0 && sectors.length === 0;
  const level = LEVELS[profile.investor_level] ?? null;

  const question = [
    "Peux-tu m'aider à comprendre ma sélection",
    stocks.length ? ` : ${stocks.slice(0, 8).map((q) => q.symbol).join(", ")}` : "",
    sectors.length ? `${stocks.length ? ", ainsi que" : " :"} ${sectors.length > 1 ? "les secteurs" : "le secteur"} ${sectors.map((s) => `« ${s.sector} »`).join(", ")}` : "",
    " ? Explique ce que montrent leurs chiffres (PER, rendement, variation depuis janvier) et ce que je dois vérifier, sans me dire quoi acheter ou vendre.",
  ].join("");
  const assistantLink = !empty && getAiProvider() ? `/assistant?q=${encodeURIComponent(question)}` : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Investir"
        title="Ma sélection"
        description="Les sociétés et les secteurs que vous suivez, analysés à part avec les chiffres officiels de la dernière séance. Une aide pour comprendre, jamais un conseil d'achat ou de vente."
        actions={
          assistantLink && (
            <Link href={assistantLink} className={buttonVariants({ variant: "outline" })}>
              <Bot className="size-4" aria-hidden />
              Demander à PILOT
            </Link>
          )
        }
      />

      {isDemo ? <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} /> : session && <BocSource session={session} />}

      <SectionCard title="Composer ma sélection" description="Vos choix sont enregistrés dans votre compte ; vous seul les voyez.">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2.5">
            <h3 className="text-sm font-medium">Les secteurs qui vous intéressent</h3>
            <SectorPicker sectors={sectorChoices} followed={sectors.map((s) => s.sector)} />
          </div>
          <div className="space-y-2.5">
            <h3 className="text-sm font-medium">Les sociétés que vous suivez</h3>
            <CompanyPicker companies={companies} followedIds={followedIds} />
            <p className="text-xs text-muted-foreground">
              Vous pouvez aussi cliquer sur l&apos;étoile d&apos;une société dans{" "}
              <Link href="/marche" className="underline underline-offset-2 hover:text-foreground">
                Marché BRVM
              </Link>
              .
            </p>
          </div>
        </div>
      </SectionCard>

      {empty && (
        <EmptyState
          icon={Star}
          title="Votre sélection est vide"
          description="Choisissez un ou plusieurs secteurs, ou cherchez une société ci-dessus. Cette page rassemblera alors leurs chiffres officiels et des explications pour apprendre à les lire."
        />
      )}

      {stocks.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard
              className="col-span-2 lg:col-span-1"
              label="Sociétés suivies"
              value={<span className="tabular">{stocks.length}</span>}
              sub={`dans ${new Set(stocks.map((q) => q.sector)).size} secteur(s)`}
            />
            <StatCard
              label="Variation du jour"
              hint="Moyenne simple des variations de vos sociétés lors de la dernière séance (titres suspendus exclus). Ce n'est pas la performance d'un portefeuille."
              value={<Trend value={summary.avgChangePct} />}
              sub={<>Marché : {formatPct(market.avgChangePct, { signed: true })}</>}
            />
            <StatCard
              label="Depuis le 1er janvier"
              hint="Moyenne simple des variations depuis le début de l'année publiées dans le Bulletin Officiel de la Cote."
              value={<Trend value={summary.avgYtdPct} />}
              sub={<>Marché : {formatPct(market.avgYtdPct, { signed: true })}</>}
            />
            <StatCard
              label="PER médian"
              hint="Price Earning Ratio : cours rapporté au bénéfice par action. La médiane est la valeur du milieu : la moitié des sociétés est au-dessus, l'autre en dessous."
              value={<span className="tabular">{per(summary.medianPer)}</span>}
              sub={<>Marché : {per(market.medianPer)}</>}
            />
            <StatCard
              label="Rendement net médian"
              hint="Dernier dividende net rapporté au cours. Un dividende passé ne garantit pas les suivants."
              value={<span className="tabular">{formatPct(summary.medianYield)}</span>}
              sub={<>Marché : {formatPct(market.medianYield)}</>}
            />
          </div>

          <SectionCard
            title="Mes sociétés"
            description={`Cours de clôture et indicateurs publiés par la BRVM · médianes du marché : PER ${per(market.medianPer)}, rendement net ${formatPct(market.medianYield)}`}
          >
            <div className="relative -mx-4 overflow-x-auto sm:-mx-5">
              <table className={`w-full text-sm ${year ? "min-w-[700px]" : "min-w-[640px]"}`}>
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">Société</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Cours</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Jour</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Depuis janv.</th>
                    {year && (
                      <th scope="col" className="px-2 py-2 text-right font-medium" title={`Depuis la séance du ${formatDate(year.refDate)}, fractionnements compris, hors dividendes et droits détachés`}>
                        Sur 1 an
                      </th>
                    )}
                    <th scope="col" className="px-2 py-2 text-right font-medium">PER</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Rdt net</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Dernier dividende</th>
                    <th scope="col" className="px-4 py-2 sm:px-5">
                      <span className="sr-only">Suivi</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {stocks.map((q) => (
                    <tr key={q.securityId}>
                      <td className="px-4 py-2 sm:px-5">
                        <Link href={`/marche/${q.symbol}`} className="font-medium hover:underline">
                          {q.symbol}
                        </Link>
                        {q.suspended && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Suspendu</span>}
                        <p className="max-w-[220px] truncate text-xs text-muted-foreground">
                          {q.companyName} · {q.sector}
                        </p>
                      </td>
                      <td className="tabular px-2 py-2 text-right">{formatNumber(q.close)}</td>
                      <td className="px-2 py-2 text-right">
                        <Trend value={q.changePct} className="text-xs" />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <Trend value={q.ytdChangePct} className="text-xs" />
                      </td>
                      {year && (
                        <td className="px-2 py-2 text-right">
                          <Trend value={year.bySecurity.get(q.securityId) ?? null} className="text-xs" />
                        </td>
                      )}
                      <td className="tabular px-2 py-2 text-right">{per(q.per)}</td>
                      <td className="tabular px-2 py-2 text-right">{formatPct(q.netYield)}</td>
                      <td className="tabular px-2 py-2 text-right text-xs">{q.lastDividendNet != null ? formatFCFA(q.lastDividendNet) : "—"}</td>
                      <td className="px-4 py-1 text-right sm:px-5">
                        <div className="flex justify-end">
                          {!isDemo && <PriceAlertButton securityId={q.securityId} symbol={q.symbol} price={q.close} alerts={alerts.filter((a) => a.securityId === q.securityId)} />}
                          <WatchButton securityId={q.securityId} symbol={q.symbol} followed />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {!isDemo && (
            <SectionCard
              title="Mes alertes de cours"
              description="Vous êtes prévenu dans l'application et sur vos appareils dès qu'un cours de clôture officiel remplit la condition. Une alerte se déclenche une seule fois."
            >
              <PriceAlertList alerts={alerts} />
            </SectionCard>
          )}

          <SectionCard
            title="Ce que disent les chiffres"
            description={`Remarques calculées automatiquement à partir du Bulletin Officiel de la Cote${level ? ` et de votre niveau déclaré (${level})` : ""}. Elles aident à apprendre, pas à décider à votre place.`}
          >
            {notes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun point particulier ne ressort des chiffres publiés pour vos sociétés.</p>
            ) : (
              <ul className="space-y-4">
                {notes.map((n) => (
                  <li key={n.id} className="flex gap-3">
                    {n.tone === "attention" ? (
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
                    ) : (
                      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium">{n.title}</p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{n.text}</p>
                      {n.lesson && (
                        <Link href={n.lesson.href} className="inline-flex items-center gap-1 text-xs font-medium text-gold-text hover:underline">
                          Leçon : {n.lesson.label}
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}

      {sectors.length > 0 && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Layers className="size-4 text-muted-foreground" aria-hidden />
            Mes secteurs
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {sectors.map((s) => (
              <SectorCard key={s.sector} stats={s} marketPer={market.medianPer} marketYield={market.medianYield} followed={watchlist.securityIds} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Les plus fortes et plus faibles variations décrivent le passé ; elles ne disent rien de l&apos;avenir.</p>
        </div>
      )}

      <Disclaimer />
    </div>
  );
}

function SectorCard({ stats, marketPer, marketYield, followed }: { stats: SectorStats; marketPer: number | null; marketYield: number | null; followed: Set<string> }) {
  return (
    <SectionCard title={stats.sector} description={`${stats.count} société(s) cotée(s)`}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
        <Stat label="Jour (moyenne)" value={<Trend value={stats.avgChangePct} className="text-sm" />} />
        <Stat label="Depuis janv. (moyenne)" value={<Trend value={stats.avgYtdPct} className="text-sm" />} />
        <Stat label="PER médian" value={per(stats.medianPer)} sub={`marché ${per(marketPer)}`} />
        <Stat label="Rdt net médian" value={formatPct(stats.medianYield)} sub={`marché ${formatPct(marketYield)}`} />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Dernière séance : <span className="text-positive">{stats.up} en hausse</span> · <span className="text-negative">{stats.down} en baisse</span> · {stats.flat} inchangée(s)
        {stats.best && stats.worst && (
          <>
            <br />
            Depuis janvier, la plus forte progression est {stats.best.symbol} ({formatPct(stats.best.ytdPct, { signed: true })}), la plus faible {stats.worst.symbol} (
            {formatPct(stats.worst.ytdPct, { signed: true })}).
          </>
        )}
      </p>
      <ul className="mt-3 divide-y border-t">
        {stats.quotes.map((q) => (
          <li key={q.securityId} className="flex items-center justify-between gap-3 py-1.5">
            <div className="min-w-0 flex-1 truncate">
              <Link href={`/marche/${q.symbol}`} className="text-sm font-medium hover:underline">
                {q.symbol}
              </Link>
              <span className="ml-1.5 text-xs text-muted-foreground" title={q.companyName}>
                {q.companyName}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="tabular hidden text-xs text-muted-foreground sm:inline">{formatNumber(q.close)} FCFA</span>
              <Trend value={q.changePct} className="w-[72px] justify-end text-xs" />
              <WatchButton securityId={q.securityId} symbol={q.symbol} followed={followed.has(q.securityId)} />
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 font-semibold">{value}</dd>
      {sub && <dd className="text-[11px] text-muted-foreground">{sub}</dd>}
    </div>
  );
}
