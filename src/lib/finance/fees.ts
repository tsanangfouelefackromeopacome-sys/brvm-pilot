/**
 * Frais d'une opération à la BRVM
 * ===============================
 * Un avis d'opéré comprend :
 *  - les commissions de marché, identiques pour toutes les SGI : BRVM 0,2 % et DC/BR 0,1 % du
 *    montant de la transaction, payées par l'acheteur et par le vendeur
 *    (source : brvm.org, « Quels sont les frais applicables ? ») ;
 *  - le courtage de la SGI, fixé librement par chaque SGI (grille homologuée) ;
 *  - les taxes éventuelles sur ce courtage (selon le pays).
 * Deux façons de décrire un tarif :
 *  - « global » : un seul taux tout compris (ex. 1 % sur l'avis d'opéré) ;
 *  - « detail » : courtage SGI (+ minimum, + taxe), commissions BRVM et DC/BR en plus
 *    sauf si la grille indique qu'elles sont incluses.
 */

export const MARKET_FEES = {
  brvmPct: 0.2,
  dcbrPct: 0.1,
  sourceLabel: "brvm.org — « Quels sont les frais applicables ? »",
  sourceUrl: "https://www.brvm.org/fr/node/312",
} as const;

export interface FeeSchedule {
  mode: "global" | "detail";
  /** Taux global (mode global) ou courtage SGI (mode détail), en % */
  buyPct: number;
  sellPct: number;
  /** Courtage minimum par opération (FCFA), mode détail */
  minCommission: number | null;
  /** Taxe sur le courtage (%), mode détail */
  taxPct: number;
  /** Mode détail : le courtage inclut déjà les commissions BRVM et DC/BR */
  marketFeesIncluded?: boolean;
}

export interface FeeLine {
  label: string;
  amount: number;
}

export interface FeeEstimate {
  total: number;
  lines: FeeLine[];
  /** Total rapporté au montant brut (%) */
  effectivePct: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const pct = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 }).format(n)} %`;

/** Frais estimés d'une opération de montant brut `gross` (quantité × cours). */
export function computeFees(side: "achat" | "vente", gross: number, s: FeeSchedule): FeeEstimate | null {
  if (!(gross > 0)) return null;
  const rate = side === "vente" ? s.sellPct : s.buyPct;
  if (!Number.isFinite(rate) || rate < 0) return null;
  const lines: FeeLine[] = [];
  if (s.mode === "global") {
    lines.push({ label: `Frais (taux global ${pct(rate)})`, amount: round2((gross * rate) / 100) });
  } else {
    let commission = (gross * rate) / 100;
    const minApplied = s.minCommission != null && s.minCommission > commission;
    if (minApplied) commission = s.minCommission!;
    lines.push({ label: minApplied ? "Courtage SGI (minimum)" : `Courtage SGI (${pct(rate)})`, amount: round2(commission) });
    if (s.taxPct > 0) lines.push({ label: `Taxe sur le courtage (${pct(s.taxPct)})`, amount: round2((commission * s.taxPct) / 100) });
    if (!s.marketFeesIncluded) {
      lines.push({ label: `Commission BRVM (${pct(MARKET_FEES.brvmPct)})`, amount: round2((gross * MARKET_FEES.brvmPct) / 100) });
      lines.push({ label: `Commission DC/BR (${pct(MARKET_FEES.dcbrPct)})`, amount: round2((gross * MARKET_FEES.dcbrPct) / 100) });
    }
  }
  const total = round2(lines.reduce((sum, l) => sum + l.amount, 0));
  return { total, lines, effectivePct: Math.round((total / gross) * 1_000_000) / 10_000 };
}

/**
 * Taux déduit des opérations déjà saisies chez une SGI : médiane des frais ÷ montant brut des
 * dernières opérations avec frais (5 au plus). Null s'il n'y en a pas.
 */
export function deducedRatePct(trades: { side: "achat" | "vente"; quantity: number; unitPrice: number; fees: number; date: string }[], side: "achat" | "vente"): number | null {
  const rates = trades
    .filter((t) => t.side === side && t.fees > 0 && t.quantity > 0 && t.unitPrice > 0)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 5)
    .map((t) => (t.fees / (t.quantity * t.unitPrice)) * 100)
    .filter((r) => r > 0 && r < 10)
    .sort((a, b) => a - b);
  if (!rates.length) return null;
  const mid = Math.floor(rates.length / 2);
  const median = rates.length % 2 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;
  return Math.round(median * 10_000) / 10_000;
}
