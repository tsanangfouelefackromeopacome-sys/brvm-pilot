import { Banknote, Coins, Layers, PiggyBank, Percent, TrendingUp } from "lucide-react";
import { StatCard } from "@/components/common/stat-card";
import { formatFCFA, formatPct } from "@/lib/format";
import type { PortfolioSummary } from "@/lib/finance/portfolio";

export function KpiGrid({ summary, dividendsReceived }: { summary: PortfolioSummary; dividendsReceived: number }) {
  const tone = (v: number) => (v > 0 ? "positive" : v < 0 ? "negative" : "default");
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <StatCard
        label="Valeur du portefeuille"
        value={formatFCFA(summary.marketValue)}
        icon={Banknote}
        hint="Quantité détenue de chaque titre × dernier cours connu. Les titres sans cours disponible ne sont pas valorisés."
        sub={summary.unpricedPositions > 0 ? `${summary.unpricedPositions} titre(s) sans cours` : "Au dernier cours connu"}
        className="col-span-2 lg:col-span-1"
        tone="gold"
      />
      <StatCard
        label="Montant investi"
        value={formatFCFA(summary.investedAmount)}
        icon={PiggyBank}
        hint="Coût d'acquisition des titres encore détenus (prix moyen pondéré, frais d'achat inclus)."
        sub={`Total des achats : ${formatFCFA(summary.totalBought)}`}
      />
      <StatCard
        label="Plus-value latente"
        value={formatFCFA(summary.unrealizedPnl, { signed: true })}
        icon={TrendingUp}
        tone={tone(summary.unrealizedPnl)}
        hint="Gain ou perte théorique sur les titres encore détenus (non encaissé). Elle peut disparaître si le cours baisse."
        sub="Titres détenus"
      />
      <StatCard
        label="Plus-value réalisée"
        value={formatFCFA(summary.realizedPnl, { signed: true })}
        icon={Layers}
        tone={tone(summary.realizedPnl)}
        hint="Gain ou perte définitivement constaté lors de vos ventes, frais de vente déduits."
        sub="Titres vendus"
      />
      <StatCard
        label="Rendement global"
        value={formatPct(summary.totalReturnPct, { signed: true })}
        icon={Percent}
        tone={tone(summary.totalReturnPct ?? 0)}
        hint="(Plus-values réalisées + latentes) ÷ total des achats, frais inclus. Les dividendes ne sont pas inclus ici."
        sub={`${summary.openPositions} titre(s) détenu(s)`}
      />
      <StatCard
        label="Dividendes perçus"
        value={formatFCFA(dividendsReceived)}
        icon={Coins}
        hint="Somme des dividendes nets que vous avez déclarés comme reçus."
        sub="Montants nets saisis"
      />
    </div>
  );
}
