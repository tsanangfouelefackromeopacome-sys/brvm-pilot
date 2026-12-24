import { BookOpen, Image as ImageIcon } from "lucide-react";
import Link from "next/link";
import { DemoBadge } from "@/components/common/demo-notice";
import { Trend } from "@/components/common/trend";
import { formatCompactFCFA, formatDateLong, formatFCFA, formatPct, trendClass } from "@/lib/format";
import type { RecapMove, SessionRecap } from "@/lib/market/session-recap";
import { cn } from "@/lib/utils";

function MoveList({ moves, withAmount = false }: { moves: RecapMove[]; withAmount?: boolean }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {moves.map((m) => (
        <li key={m.securityId} className="flex items-center justify-between gap-3 text-sm">
          <Link href={`/marche/${m.symbol}`} className="min-w-0 truncate hover:text-gold-text">
            <span className="font-medium">{m.symbol}</span> <span className="text-muted-foreground">{m.name}</span>
          </Link>
          <span className="flex shrink-0 items-center gap-3">
            {withAmount && m.change != null && (
              <span className={cn("tabular hidden text-xs sm:inline", trendClass(m.change))}>{formatFCFA(m.change, { signed: true })}</span>
            )}
            <Trend value={m.changePct} className="text-xs" showIcon={false} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Bilan de la dernière séance : humeur du marché, effet sur le portefeuille,
 * favoris et mot du jour. Cible du lien de la notification du soir (#bilan).
 */
export function SessionRecapCard({
  recap,
  hasHoldings,
  term,
  reportHref,
  footer,
}: {
  recap: SessionRecap;
  hasHoldings: boolean;
  term: { term: string; slug: string; simple_definition: string } | null;
  /** Bilan en image de la séance, s'il est publié */
  reportHref?: string | null;
  footer?: React.ReactNode;
}) {
  if (!recap.sessionDate) return null;
  const priced = recap.up + recap.flat + recap.down;
  const share = (n: number) => (priced > 0 ? `${(n / priced) * 100}%` : "0%");
  const portfolio = recap.portfolio;

  return (
    <section id="bilan" className="scroll-mt-24 rounded-xl border bg-card" aria-labelledby="bilan-titre">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 id="bilan-titre" className="text-sm font-semibold">Bilan de la séance</h2>
          <p className="mt-0.5 text-xs text-muted-foreground first-letter:uppercase">{formatDateLong(recap.sessionDate)}</p>
        </div>
        {recap.isDemo && <DemoBadge label="Cours fictifs" />}
        {reportHref && (
          <Link href={reportHref} className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold-soft/50 px-2.5 py-1 text-xs font-medium text-gold-text hover:bg-gold-soft">
            <ImageIcon className="size-3.5" aria-hidden /> Voir le bilan en image
          </Link>
        )}
      </header>

      <div className="grid gap-5 p-4 sm:p-5 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Humeur du marché</p>
            <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              <span className="bg-positive" style={{ width: share(recap.up) }} />
              <span className="bg-muted-foreground/40" style={{ width: share(recap.flat) }} />
              <span className="bg-negative" style={{ width: share(recap.down) }} />
            </div>
            <p className="tabular mt-1.5 flex justify-between gap-2 text-xs">
              <span className="text-positive">{recap.up} en hausse</span>
              <span className="text-muted-foreground">{recap.flat} stable{recap.flat > 1 ? "s" : ""}</span>
              <span className="text-negative">{recap.down} en baisse</span>
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Valeur échangée</dt>
              <dd className="tabular mt-0.5 font-semibold">{formatCompactFCFA(recap.tradedValue)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Plus forte hausse</dt>
              <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-semibold">
                {recap.topGainer ? (
                  <>
                    <Link href={`/marche/${recap.topGainer.symbol}`} className="hover:text-gold-text">{recap.topGainer.symbol}</Link>
                    <Trend value={recap.topGainer.changePct} className="text-xs" showIcon={false} />
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
          {term && (
            <div className="border-l-2 border-gold pl-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <BookOpen className="size-3.5" aria-hidden /> Le mot du jour
              </p>
              <p className="mt-1 text-sm">
                <Link href={`/lexique/${term.slug}`} className="font-medium hover:text-gold-text">{term.term}</Link>
                <span className="text-muted-foreground"> : {term.simple_definition}</span>
              </p>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-lg bg-muted/60 p-3.5">
            <p className="text-xs text-muted-foreground">Votre portefeuille sur la séance</p>
            {portfolio ? (
              <>
                <p className={cn("tabular mt-1 text-xl font-semibold", trendClass(portfolio.change))}>
                  {formatFCFA(portfolio.change, { signed: true })}
                  {portfolio.changePct != null && <span className="ml-2 text-sm font-medium">{formatPct(portfolio.changePct, { signed: true })}</span>}
                </p>
                <MoveList moves={portfolio.moves.slice(0, 4)} withAmount />
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {hasHoldings ? "Aucun de vos titres n'a été coté à cette séance." : "Ajoutez vos titres pour voir chaque soir l'effet de la séance sur votre portefeuille."}{" "}
                {!hasHoldings && (
                  <Link href="/portefeuille?ajouter=1" className="text-gold-text underline underline-offset-2 hover:decoration-2">Ajouter une transaction</Link>
                )}
              </p>
            )}
          </div>
          {recap.watchlist.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground">Vos favoris</p>
              <MoveList moves={recap.watchlist.slice(0, 3)} />
            </div>
          )}
        </div>
      </div>
      {footer}
    </section>
  );
}
