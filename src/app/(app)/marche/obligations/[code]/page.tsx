import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { PriceChart } from "@/components/charts/price-chart";
import { ScrollRegion } from "@/components/ui/scroll-region";
import {
  BOND_AMORTIZATION_LABELS,
  BOND_FAMILY_LABELS,
  BOND_ISSUER_LABELS,
  BOND_PERIODICITY_LABELS,
  bondSlug,
  sovereignCountry,
  symbolFromSlug,
} from "@/lib/market/bonds";
import type { BondFamily, BondIssuerType } from "@/lib/market/boc/types";
import { formatCompactFCFA, formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { getBondBySymbol } from "@/server/queries/bonds";

type Params = Promise<{ code: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { code } = await params;
  return { title: symbolFromSlug(code) ?? "Obligation" };
}

const STATUS_LABEL: Record<string, string> = {
  annoncee: "Première cotation annoncée",
  sortie: "Ne figure plus dans la cote",
};

export default async function BondPage({ params }: { params: Params }) {
  const { code } = await params;
  const symbol = symbolFromSlug(code);
  if (!symbol) notFound();
  const data = await getBondBySymbol(symbol);
  if (!data) notFound();
  const { bond, quotes, news, siblings, siblingCount } = data;

  const family = bond.family as BondFamily | null;
  const issuerType = bond.issuer_type as BondIssuerType | null;
  const country = sovereignCountry(bond.symbol, bond.name);
  const pctOfNominal = bond.reference_price != null && bond.nominal_value ? (bond.reference_price / bond.nominal_value) * 100 : null;
  // Coupon annuel (taux × nominal restant) rapporté au cours : indicateur simple, pas un rendement actuariel
  const currentYield =
    bond.coupon_rate != null && bond.nominal_value && bond.reference_price ? (bond.coupon_rate * bond.nominal_value) / bond.reference_price : null;
  const history = [...quotes].reverse().flatMap((q) => {
    const value = q.price ?? q.reference_price;
    return value != null ? [{ date: q.session_date, value }] : [];
  });
  const tradedSessions = quotes.filter((q) => q.volume > 0);

  return (
    <div className="space-y-6">
      <Link data-back-link href="/marche/obligations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Obligations
      </Link>

      <header className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-gold/40 bg-gold-soft px-2 py-0.5 text-xs font-semibold tracking-wider text-gold-text">{bond.symbol}</span>
          {STATUS_LABEL[bond.status] && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{STATUS_LABEL[bond.status]}</span>}
          {bond.suspended && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Cotation suspendue</span>}
          {bond.ex_coupon && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Ex-coupon</span>}
          <span className="text-xs text-muted-foreground">
            {family ? BOND_FAMILY_LABELS[family] : "Obligation"}
            {issuerType && ` · ${BOND_ISSUER_LABELS[issuerType]}`}
            {country && ` · ${country}`}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{bond.name}</h1>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="tabular text-3xl font-semibold">{bond.reference_price != null ? formatFCFA(bond.reference_price) : "Cours indisponible"}</p>
          {pctOfNominal != null && <p className="tabular text-sm text-muted-foreground">{formatNumber(pctOfNominal, 2)} % du nominal</p>}
          <p className="text-xs text-muted-foreground">
            {bond.status === "annoncee"
              ? `Première cotation annoncée${bond.announced_listing_date ? ` le ${formatDate(bond.announced_listing_date)}` : ""}`
              : `Cours de référence du ${formatDate(bond.reference_on)}${bond.reference_source === "brvm" ? " (page brvm.org, en attendant le bulletin)" : bond.reference_source === "boc" ? " (Bulletin Officiel de la Cote)" : ""}`}
          </p>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <SectionCard title="Caractéristiques" description="Bulletin Officiel de la Cote et page « Cours obligations » de brvm.org">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3">
              <Item label="Taux d'intérêt" value={bond.coupon_rate != null ? `${formatNumber(bond.coupon_rate, 2)} %` : "Voir le nom officiel"} hint="Taux indiqué dans le nom officiel de l'obligation. Certains emprunts ont un taux variable (taux de base + marge)." />
              <Item label="Durée (années)" value={bond.start_year && bond.end_year ? `${bond.start_year} – ${bond.end_year}` : "—"} />
              <Item
                label="Valeur nominale restante"
                value={formatFCFA(bond.nominal_value)}
                hint="Capital restant dû par obligation après les remboursements déjà effectués ; les intérêts sont calculés sur ce montant."
              />
              <Item label="Paiement des coupons" value={bond.periodicity ? (BOND_PERIODICITY_LABELS[bond.periodicity] ?? bond.periodicity) : "—"} />
              <Item
                label="Prochain coupon"
                value={bond.next_coupon_date ? formatDate(bond.next_coupon_date) : "—"}
                extra={bond.next_coupon_amount != null ? `${formatFCFA(bond.next_coupon_amount, { decimals: 2 })} net par obligation` : undefined}
                hint="Échéance de paiement des intérêts et montant net publiés dans le Bulletin Officiel de la Cote."
              />
              <Item
                label="Dernier coupon payé"
                value={bond.last_coupon_date ? formatDate(bond.last_coupon_date) : "—"}
                extra={bond.last_coupon_amount != null ? formatFCFA(bond.last_coupon_amount, { decimals: 2 }) : undefined}
                hint="Date et montant indiqués sur la page « Cours obligations » de brvm.org."
              />
              <Item
                label="Coupon couru"
                value={bond.accrued_coupon != null ? formatFCFA(bond.accrued_coupon, { decimals: 2 }) : "—"}
                extra={bond.accrued_on ? `au ${formatDate(bond.accrued_on)}` : undefined}
                hint="Intérêts accumulés depuis le dernier paiement, que l'acheteur verse au vendeur en plus du cours."
              />
              <Item label="Dernière séance avec échanges" value={bond.last_traded_on ? formatDate(bond.last_traded_on) : "Aucune depuis le suivi"} />
              <Item
                label="Date d'émission"
                value={bond.issue_date ? formatDate(bond.issue_date) : "—"}
                hint="Colonne « Date émission » de la page « Cours obligations » de brvm.org."
              />
              {currentYield != null && (
                <Item
                  label="Rendement courant (indicatif)"
                  value={formatPct(currentYield)}
                  hint="Coupon annuel (taux × nominal restant) rapporté au cours de référence. Il ne tient compte ni des remboursements, ni du coupon couru, ni de la fiscalité : ce n'est pas le rendement à l'échéance."
                />
              )}
            </dl>
            {bond.amortization && (
              <p className="mt-4 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Remboursement du capital ({bond.amortization}) : </span>
                {BOND_AMORTIZATION_LABELS[bond.amortization] ?? "type indiqué dans le Bulletin Officiel de la Cote."}
              </p>
            )}
          </SectionCard>

          <SectionCard
            title="Historique des séances"
            description={quotes.length ? `${quotes.length} séance(s) du Bulletin Officiel de la Cote depuis le début du suivi` : "Bulletin Officiel de la Cote"}
          >
            {quotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune séance enregistrée pour l'instant : l'historique se construit à chaque nouveau bulletin.</p>
            ) : (
              <div className="space-y-4">
                {history.length >= 5 && <PriceChart data={history} label={`Cours ${bond.symbol}`} height={220} />}
                <ScrollRegion label="Historique des séances, tableau défilant" className="relative -mx-1 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th scope="col" className="px-1 py-2 text-left font-medium">Séance</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Cours du jour</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Cours de référence</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Volume</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Valeur</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Coupon couru</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {quotes.slice(0, 30).map((q) => (
                        <tr key={q.session_date}>
                          <td className="px-1 py-2">{formatDate(q.session_date)}</td>
                          <td className="tabular px-1 py-2 text-right font-medium">{q.price != null ? formatFCFA(q.price) : <span className="text-muted-foreground" title="Non coté : aucun échange">NC</span>}</td>
                          <td className="tabular px-1 py-2 text-right text-muted-foreground">{formatFCFA(q.reference_price)}</td>
                          <td className="tabular px-1 py-2 text-right text-muted-foreground">{formatNumber(q.volume)}</td>
                          <td className="tabular px-1 py-2 text-right text-muted-foreground">{q.traded_value ? formatCompactFCFA(q.traded_value) : "—"}</td>
                          <td className="tabular px-1 py-2 text-right text-muted-foreground">{q.accrued_coupon != null ? formatFCFA(q.accrued_coupon, { decimals: 2 }) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollRegion>
                <p className="text-xs text-muted-foreground">
                  {tradedSessions.length} séance(s) avec échanges sur {quotes.length}. Les obligations s'échangent moins souvent que les actions : « NC » signifie qu'il n'y a pas eu d'échange.
                </p>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Actualités liées" description="Avis et communiqués de la BRVM qui citent cette obligation">
            {news.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun avis ni communiqué rattaché pour l'instant. Ils apparaissent ici dès leur publication par la BRVM.</p>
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
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {siblings.length > 0 && (
            <SectionCard
              title={`Autres obligations ${bond.symbol.split(".")[0]}`}
              description={siblingCount > siblings.length ? `Même code émetteur : ${siblings.length} premières échéances sur ${siblingCount}` : "Même code émetteur à la BRVM"}
            >
              <ul className="divide-y text-sm">
                {siblings.map((s) => (
                  <li key={s.symbol}>
                    <Link href={`/marche/obligations/${bondSlug(s.symbol)}`} className="group flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="font-semibold group-hover:text-gold-text">{s.symbol}</span>
                        <span className="block truncate text-xs text-muted-foreground">{s.name}</span>
                      </span>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">
                        {s.status === "annoncee" ? "Annoncée" : s.coupon_rate != null ? `${formatNumber(s.coupon_rate, 2)} %` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {siblingCount > siblings.length && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Toutes les obligations {bond.symbol.split(".")[0]} : recherchez « {bond.symbol.split(".")[0]} » dans la{" "}
                  <Link href="/marche/obligations#liste-obligations" className="underline underline-offset-2 hover:text-foreground">
                    liste des obligations
                  </Link>
                  .
                </p>
              )}
            </SectionCard>
          )}
        </div>
      </div>

      <Disclaimer />
    </div>
  );
}

function Item({ label, value, extra, hint }: { label: string; value: React.ReactNode; extra?: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint && <InfoHint label={label} text={hint} />}
      </dt>
      <dd className="tabular mt-0.5 font-semibold">{value}</dd>
      {extra && <dd className="text-xs text-muted-foreground">{extra}</dd>}
    </div>
  );
}
