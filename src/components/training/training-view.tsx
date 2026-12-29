import { Banknote, GraduationCap, Percent, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { AllocationBars } from "@/components/charts/allocation-bars";
import { allocation } from "@/lib/finance/portfolio";
import { formatDate, formatFCFA, formatNumber, formatPct, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TrainingOverview } from "@/server/queries/training";
import { TrainingOrderButton, type OrderSecurity } from "./order-dialog";

/** Bandeau « argent fictif » commun aux écrans d'entraînement. */
export function TrainingNotice({ brokerName, sessionDate }: { brokerName: string | null; sessionDate: string | null }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-gold/40 bg-gold-soft/40 p-4 text-sm">
      <GraduationCap className="mt-0.5 size-5 shrink-0 text-gold-text" aria-hidden />
      <p className="leading-relaxed">
        <span className="mr-1.5 rounded-full bg-gold px-2 py-0.5 text-xs font-semibold text-black">Argent fictif</span>
        Portefeuille d&apos;entraînement : rien n&apos;est acheté ni vendu pour de vrai, et il n&apos;est jamais additionné à vos vrais portefeuilles ni au tableau de bord. Les ordres sont exécutés au cours de
        clôture officiel {sessionDate ? `de la séance du ${formatDate(sessionDate)}` : "de la dernière séance"} (Bulletin Officiel de la Cote){brokerName ? `, avec les frais de la grille de ${brokerName}` : ""}. Les
        dividendes ne sont pas ajoutés aux liquidités.
      </p>
    </div>
  );
}

export function TrainingView({ data }: { data: TrainingOverview }) {
  const { portfolio, summary, orders, official, broker, meta } = data;
  const open = summary.portfolio.positions.filter((p) => p.quantity > 0).sort((a, b) => (b.marketValue ?? b.costBasis) - (a.marketValue ?? a.costBasis));
  const held = Object.fromEntries(open.map((p) => [p.securityId, p.quantity]));
  const securities: OrderSecurity[] = official.prices.map((p) => ({ securityId: p.securityId, symbol: p.symbol, name: p.name, price: p.price, suspended: p.suspended }));
  const orderProps = { portfolioId: portfolio.id, securities, sessionDate: official.sessionDate, schedule: broker?.schedule ?? null, brokerName: broker?.name ?? "la SGI choisie", cash: summary.cash, held };
  const tone = (v: number) => (v > 0 ? "positive" : v < 0 ? "negative" : "default");
  const split = allocation([
    ...open.map((p) => ({ key: `${meta[p.securityId]?.symbol ?? "?"} · ${meta[p.securityId]?.name ?? ""}`, value: p.marketValue ?? p.costBasis })),
    ...(summary.cash > 0 ? [{ key: "Liquidités fictives", value: summary.cash }] : []),
  ]);

  return (
    <div className="space-y-6">
      <TrainingNotice brokerName={broker?.name ?? null} sessionDate={official.sessionDate} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Valeur totale"
          value={formatFCFA(summary.totalValue)}
          icon={Banknote}
          tone="gold"
          hint="Actions détenues au dernier cours officiel + liquidités fictives restantes."
          sub={`Capital de départ : ${formatFCFA(portfolio.startingCash)}`}
          className="col-span-2 lg:col-span-1"
        />
        <StatCard label="Liquidités disponibles" value={formatFCFA(summary.cash)} icon={Wallet} hint="Capital de départ − achats (frais compris) + ventes (frais déduits)." sub="Pour vos prochains achats" />
        <StatCard
          label="Résultat depuis le départ"
          value={formatFCFA(summary.result, { signed: true })}
          icon={Percent}
          tone={tone(summary.result)}
          hint="Valeur totale − capital de départ. Les frais payés sont déjà déduits."
          sub={formatPct(summary.resultPct, { signed: true })}
        />
        <StatCard label="Frais payés" value={formatFCFA(summary.feesPaid, { decimals: 2 })} icon={Receipt} hint="Courtage, taxe et commissions BRVM et DC/BR de tous vos ordres fictifs." sub={`${orders.length} ordre(s)`} />
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Premier ordre fictif"
          description={`Vous disposez de ${formatFCFA(portfolio.startingCash)} fictifs. Choisissez une société, un nombre d'actions, et regardez les frais avant de confirmer : c'est exactement ce que vous paieriez chez ${broker?.name ?? "votre SGI"}. Ensuite, suivez l'évolution de votre portefeuille séance après séance.`}
          action={<TrainingOrderButton {...orderProps} label="Passer mon premier ordre" />}
        />
      ) : (
        <>
          <SectionCard title="Positions" description={official.sessionDate ? `Valorisées au cours officiel de la séance du ${formatDate(official.sessionDate)}` : undefined}>
            {open.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune position ouverte : tout a été vendu. Vos liquidités fictives sont disponibles pour de nouveaux achats.</p>
            ) : (
              <div className="relative -mx-1 overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="px-1 py-2 text-left font-medium">Société</th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">Quantité</th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">
                        <span className="inline-flex items-center gap-1">
                          PMP
                          <InfoHint label="Prix moyen pondéré" text="Prix moyen d'achat par action, frais d'achat inclus." />
                        </span>
                      </th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">Cours officiel</th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">Valeur</th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">Plus-value latente</th>
                      <th scope="col" className="px-1 py-2 text-right font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {open.map((p) => {
                      const m = meta[p.securityId];
                      return (
                        <tr key={p.securityId}>
                          <td className="px-1 py-2.5">
                            <Link href={`/marche/${m?.symbol}`} className="font-semibold hover:text-gold-text">
                              {m?.symbol}
                            </Link>
                            <span className="block max-w-[200px] truncate text-xs text-muted-foreground">{m?.name}</span>
                          </td>
                          <td className="tabular px-1 py-2.5 text-right">{formatNumber(p.quantity)}</td>
                          <td className="tabular px-1 py-2.5 text-right">{formatFCFA(p.averageCost, { decimals: 2 })}</td>
                          <td className="tabular px-1 py-2.5 text-right">{formatFCFA(p.lastPrice)}</td>
                          <td className="tabular px-1 py-2.5 text-right font-medium">{formatFCFA(p.marketValue)}</td>
                          <td className={cn("tabular px-1 py-2.5 text-right font-medium", trendClass(p.unrealizedPnl))}>
                            {formatFCFA(p.unrealizedPnl, { signed: true })}
                            <span className="block text-xs">{formatPct(p.unrealizedPnlPct, { signed: true })}</span>
                          </td>
                          <td className="px-1 py-2.5 text-right">
                            <TrainingOrderButton {...orderProps} initial={{ securityId: p.securityId, side: "vente" }} label={`Vendre ${m?.symbol ?? ""}`} variant="ghost" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard title="Répartition" description="Part de chaque titre et des liquidités dans la valeur totale">
              <AllocationBars items={split} />
            </SectionCard>
            <SectionCard title="Ce que montre l'entraînement" description="Des repères pour apprendre, pas des conseils">
              <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                <li>
                  Les frais comptent : vous avez payé <span className="font-medium text-foreground">{formatFCFA(summary.feesPaid, { decimals: 2 })}</span>, soit{" "}
                  {formatPct(portfolio.startingCash > 0 ? (summary.feesPaid / portfolio.startingCash) * 100 : null)} de votre capital de départ. Multiplier les allers-retours les fait grimper.
                </li>
                <li>
                  {open.length <= 1
                    ? "Une seule société en portefeuille : son cours décide de tout. Comparez avec un portefeuille réparti sur plusieurs sociétés et secteurs."
                    : `${open.length} sociétés détenues : regardez la répartition ci-contre pour voir si l'une d'elles pèse trop lourd.`}
                </li>
                <li>Le cours bouge chaque séance : revenez après les prochains bulletins pour voir comment vos choix évoluent dans le temps.</li>
              </ul>
            </SectionCard>
          </div>

          <SectionCard title="Historique des ordres fictifs" description={`${orders.length} ordre(s), du plus récent au plus ancien`}>
            <div className="relative -mx-1 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="px-1 py-2 text-left font-medium">Séance</th>
                    <th scope="col" className="px-1 py-2 text-left font-medium">Ordre</th>
                    <th scope="col" className="px-1 py-2 text-right font-medium">Quantité</th>
                    <th scope="col" className="px-1 py-2 text-right font-medium">Cours</th>
                    <th scope="col" className="px-1 py-2 text-right font-medium">Frais</th>
                    <th scope="col" className="px-1 py-2 text-right font-medium">Montant net</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {orders.map((o) => {
                    const gross = o.quantity * o.unitPrice;
                    return (
                      <tr key={o.id}>
                        <td className="px-1 py-2.5 whitespace-nowrap">{formatDate(o.sessionDate)}</td>
                        <td className="px-1 py-2.5">
                          <span className={cn("font-medium", o.side === "achat" ? "text-positive" : "text-negative")}>{o.side === "achat" ? "Achat" : "Vente"}</span> {o.symbol}
                          <span className="block max-w-[220px] truncate text-xs text-muted-foreground">{o.companyName}</span>
                        </td>
                        <td className="tabular px-1 py-2.5 text-right">{formatNumber(o.quantity)}</td>
                        <td className="tabular px-1 py-2.5 text-right">{formatFCFA(o.unitPrice)}</td>
                        <td className="tabular px-1 py-2.5 text-right">{formatFCFA(o.fees, { decimals: 2 })}</td>
                        <td className="tabular px-1 py-2.5 text-right font-medium">{formatFCFA(o.side === "achat" ? -(gross + o.fees) : gross - o.fees, { signed: true, decimals: 2 })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
