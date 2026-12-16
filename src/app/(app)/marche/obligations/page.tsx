import type { Metadata } from "next";
import { CalendarClock, ExternalLink, Landmark, Newspaper, Sparkles } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { BondTable, type BondListItem } from "@/components/market/bond-table";
import { MarketTabs } from "@/components/market/market-tabs";
import { BOND_FAMILY_SHORT, bondSlug } from "@/lib/market/bonds";
import type { BondFamily, BondIssuerType } from "@/lib/market/boc/types";
import { formatCompactFCFA, formatDate, formatFCFA, formatNumber, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getBondMarketSummary, getBonds, getRecentBondNews, getTradedBonds } from "@/server/queries/bonds";

export const metadata: Metadata = { title: "Obligations BRVM" };

const NEW_LISTING_DAYS = 90;

export default async function BondsPage() {
  const [bonds, summary, news] = await Promise.all([getBonds(), getBondMarketSummary(), getRecentBondNews(8)]);
  const traded = summary?.quotesImported ? await getTradedBonds(summary.sessionDate) : [];
  const listed = bonds.filter((b) => b.status === "cotee");
  const announced = bonds.filter((b) => b.status === "annoncee").sort((a, b) => (a.announced_listing_date ?? "").localeCompare(b.announced_listing_date ?? ""));
  const cutoff = new Date(Date.parse(todayISO()) - NEW_LISTING_DAYS * 86_400_000).toISOString().slice(0, 10);
  const newListings = listed
    .map((b) => ({ bond: b, since: b.first_seen_on ?? b.issue_date, fromBoc: Boolean(b.first_seen_on) }))
    .filter((x) => x.since && x.since >= cutoff)
    .sort((a, b) => (b.since ?? "").localeCompare(a.since ?? ""));
  // Cours lus sur brvm.org pour une séance dont le bulletin n'est pas encore importé
  const provisionalDate = listed.reduce<string | null>(
    (max, b) => (b.reference_source === "brvm" && b.reference_on && (!summary || b.reference_on > summary.sessionDate) && (!max || b.reference_on > max) ? b.reference_on : max),
    null,
  );
  const lastSession = summary?.quotesImported ? summary.sessionDate : null;
  const items: BondListItem[] = listed.map((b) => ({
    symbol: b.symbol,
    name: b.name,
    family: b.family as BondFamily | null,
    issuerType: b.issuer_type as BondIssuerType | null,
    couponRate: b.coupon_rate,
    endYear: b.end_year,
    referencePrice: b.reference_price,
    accruedCoupon: b.accrued_coupon,
    nextCouponDate: b.next_coupon_date,
    nextCouponAmount: b.next_coupon_amount,
    suspended: b.suspended,
    exCoupon: b.ex_coupon,
    tradedLastSession: lastSession !== null && b.last_traded_on === lastSession,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Marché BRVM"
        title="Obligations"
        description="Obligations cotées à la BRVM : emprunts des États, des institutions financières et des entreprises de l'UEMOA, fonds de titrisation et sukuk."
      />
      <MarketTabs />

      {listed.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Aucune obligation enregistrée pour l'instant"
          description="La liste est créée automatiquement à partir du prochain Bulletin Officiel de la Cote importé, puis tenue à jour à chaque séance : cours, coupons, nouvelles cotations et sorties de la cote."
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Source : BRVM —{" "}
            {summary?.sourceUrl ? (
              <a href={summary.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
                Bulletin Officiel de la Cote{summary.bocNumber ? ` n° ${summary.bocNumber}` : ""} du {formatDate(summary.sessionDate)}
                <ExternalLink className="ml-0.5 inline size-3 align-[-2px]" aria-hidden />
                <span className="sr-only">(PDF, nouvel onglet)</span>
              </a>
            ) : (
              "Bulletin Officiel de la Cote"
            )}{" "}
            et page{" "}
            <a href="https://www.brvm.org/fr/cours-obligations/0" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
              « Cours obligations » de brvm.org
              <ExternalLink className="ml-0.5 inline size-3 align-[-2px]" aria-hidden />
              <span className="sr-only">(nouvel onglet)</span>
            </a>{" "}
            · Cours de clôture, pas de temps réel
            {provisionalDate && ` · Cours du ${formatDate(provisionalDate)} lus sur brvm.org en attendant le bulletin de cette séance.`}
          </p>

          {summary && (
            <SectionCard
              title={`Marché obligataire · séance du ${formatDate(summary.sessionDate)}`}
              description="Chiffres publiés dans le Bulletin Officiel de la Cote"
            >
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                <Stat
                  label="Capitalisation obligataire"
                  value={summary.capitalisation != null ? `${formatNumber(summary.capitalisation / 1e9)} Md FCFA` : "—"}
                  hint="Valeur de l'ensemble des obligations cotées, publiée par la BRVM."
                />
                <Stat label="Valeur échangée" value={formatCompactFCFA(summary.tradedValue)} />
                <Stat label="Titres échangés (volume)" value={formatNumber(summary.volume)} />
                <Stat
                  label="Obligations échangées"
                  value={summary.quotesImported ? `${traded.length} sur ${summary.lines ?? listed.length}` : summary.lines != null ? `${summary.lines} lignes cotées` : "—"}
                />
              </dl>
            </SectionCard>
          )}

          {(announced.length > 0 || newListings.length > 0) && (
            <div className={cn("grid gap-6", announced.length > 0 && newListings.length > 0 && "lg:grid-cols-2")}>
              {announced.length > 0 && (
                <SectionCard title="Premières cotations annoncées" description="Rubrique « Opérations en cours » du Bulletin Officiel de la Cote">
                  <ul className="divide-y text-sm">
                    {announced.map((b) => (
                      <li key={b.symbol} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <Link href={`/marche/obligations/${bondSlug(b.symbol)}`} className="group min-w-0">
                          <span className="font-semibold group-hover:text-gold-text">{b.symbol}</span>
                          <span className="block truncate text-xs text-muted-foreground">{b.name}</span>
                        </Link>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          <CalendarClock className="size-3.5" aria-hidden />
                          {b.announced_listing_date ? formatDate(b.announced_listing_date) : "Date à venir"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}
              {newListings.length > 0 && (
                <SectionCard
                  title="Nouvelles cotations"
                  description={`Obligations entrées à la cote ces ${NEW_LISTING_DAYS} derniers jours${newListings.length > 8 ? ` : les 8 plus récentes sur ${newListings.length}` : ""}`}
                >
                  <ul className={cn("text-sm", announced.length > 0 ? "divide-y" : "grid gap-x-10 gap-y-1 lg:grid-cols-2")}>
                    {newListings.slice(0, 8).map(({ bond: b, since, fromBoc }) => (
                      <li key={b.symbol} className={cn("flex items-start justify-between gap-3", announced.length > 0 ? "py-2 first:pt-0 last:pb-0" : "py-1.5")}>
                        <Link href={`/marche/obligations/${bondSlug(b.symbol)}`} className="group min-w-0">
                          <span className="font-semibold group-hover:text-gold-text">{b.symbol}</span>
                          <span className="block truncate text-xs text-muted-foreground">{b.name}</span>
                        </Link>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground" title={fromBoc ? "Première séance où elle figure dans la cote" : "Date d'émission indiquée sur brvm.org"}>
                          <Sparkles className="size-3.5 text-gold-text" aria-hidden />
                          {formatDate(since)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}
            </div>
          )}

          {traded.length > 0 && summary && (
            <SectionCard title={`Échangées lors de la séance du ${formatDate(summary.sessionDate)}`} description="Par valeur échangée décroissante">
              <div className="-mx-4 overflow-x-auto sm:-mx-5">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">Obligation</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Cours</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Volume</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium sm:px-5">Valeur échangée</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {traded.slice(0, 15).map((q) => (
                      <tr key={q.bond.symbol}>
                        <td className="px-4 py-2 sm:px-5">
                          <Link href={`/marche/obligations/${bondSlug(q.bond.symbol)}`} className="group block">
                            <span className="font-semibold group-hover:text-gold-text">{q.bond.symbol}</span>
                            <span className="block max-w-[280px] truncate text-xs text-muted-foreground">
                              {q.bond.name}
                              {q.bond.family && q.bond.family !== "classique" ? ` · ${BOND_FAMILY_SHORT[q.bond.family as BondFamily]}` : ""}
                            </span>
                          </Link>
                        </td>
                        <td className="tabular px-2 py-2 text-right font-medium">{formatFCFA(q.price)}</td>
                        <td className="tabular px-2 py-2 text-right text-muted-foreground">{formatNumber(q.volume)}</td>
                        <td className="tabular px-4 py-2 text-right text-muted-foreground sm:px-5">{formatCompactFCFA(q.traded_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {traded.length > 15 && <p className="mt-3 text-xs text-muted-foreground">Et {traded.length - 15} autre(s) : filtre « Échangées » dans la liste ci-dessous.</p>}
            </SectionCard>
          )}

          <section aria-labelledby="liste-obligations" className="space-y-3">
            <h2 id="liste-obligations" className="text-base font-semibold">
              Toutes les obligations cotées
            </h2>
            <BondTable bonds={items} lastSession={lastSession} />
          </section>

          <SectionCard title="Actualités des obligations" description="Avis et communiqués de la BRVM rattachés automatiquement aux obligations qu'ils citent">
            {news.length === 0 ? (
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Newspaper className="mt-0.5 size-4 shrink-0" aria-hidden />
                Aucun avis ni communiqué rattaché à une obligation pour l'instant. Les nouveaux avis (cotation, radiation, suspension, paiement de coupon, notation…) sont rattachés dès leur collecte.
              </p>
            ) : (
              <ul className="divide-y text-sm">
                {news.map((n) => (
                  <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs text-muted-foreground">
                      {formatDate(n.publishedAt)} · {n.sourceName}
                    </p>
                    {n.url ? (
                      <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-2 hover:text-gold-text hover:underline">
                        {n.title}
                        <ExternalLink className="ml-1 inline size-3 align-[-1px]" aria-hidden />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                    ) : (
                      <p className="font-medium">{n.title}</p>
                    )}
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      {n.bonds.map((b) => (
                        <Link key={b.symbol} href={`/marche/obligations/${bondSlug(b.symbol)}`} className="rounded border px-1.5 py-0.5 text-[11px] font-medium hover:border-gold hover:text-gold-text">
                          {b.symbol}
                        </Link>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}

      <SectionCard
        title="Comprendre une obligation"
        description="Les mots du Bulletin Officiel de la Cote"
        action={
          <Link href="/outils/obligations" className="text-xs font-medium text-gold-text underline-offset-2 hover:underline">
            Calculer les intérêts d&apos;une obligation
          </Link>
        }
      >
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Term term="Valeur nominale">Montant prêté par obligation (souvent 10 000 FCFA), sur lequel les intérêts sont calculés. Elle diminue au fil des remboursements partiels.</Term>
          <Term term="Taux et coupon">Le taux est fixé à l'émission ; le coupon est l'intérêt versé à chaque échéance (annuelle, semestrielle ou trimestrielle).</Term>
          <Term term="Coupon couru">Intérêts accumulés depuis le dernier paiement : l'acheteur les verse au vendeur en plus du cours.</Term>
          <Term term="Amortissement">Façon dont le capital est remboursé : en une fois à l'échéance (in fine) ou par parts, éventuellement après un différé.</Term>
          <Term term="Ex-coupon">Le coupon vient d'être détaché : l'acheteur ne touchera pas ce coupon-là.</Term>
          <Term term="NC (non coté)">Aucun échange sur l'obligation lors de la séance ; le cours de référence reste le dernier connu.</Term>
        </dl>
      </SectionCard>

      <Disclaimer />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint && <InfoHint label={label} text={hint} />}
      </dt>
      <dd className="tabular mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}

function Term({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{term}</dt>
      <dd className="mt-0.5 text-muted-foreground">{children}</dd>
    </div>
  );
}
