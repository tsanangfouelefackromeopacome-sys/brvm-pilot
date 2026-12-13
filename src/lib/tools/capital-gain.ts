/**
 * Plus ou moins-value sur une action — BRVM PILOT
 *
 * Coût d'achat      = cours d'achat × quantité × (1 + frais d'achat)
 * Produit de vente  = cours de vente × quantité × (1 − frais de vente)
 * Plus-value brute  = produit de vente − coût d'achat
 * Impôt             = plus-value brute × taux d'impôt (uniquement si elle est positive)
 * Gain total        = plus-value nette + dividendes nets perçus
 * Cours d'équilibre = cours d'achat × (1 + frais d'achat) ÷ (1 − frais de vente)
 */

export interface CapitalGainInput {
  buyPrice: number;
  quantity: number;
  buyFeesPct: number;
  sellFeesPct: number;
  taxPct: number;
  /** Dividendes nets perçus par action pendant la détention */
  dividendsPerShare: number;
}

export interface CapitalGainResult {
  sellPrice: number;
  cost: number;
  proceeds: number;
  grossGain: number;
  tax: number;
  netGain: number;
  dividends: number;
  totalGain: number;
  /** Gain total rapporté au coût d'achat, en % */
  returnPct: number;
}

export function validateCapitalGain(input: CapitalGainInput): string | null {
  if (!(input.buyPrice > 0)) return "Indiquez un cours d'achat positif.";
  if (!(input.quantity >= 1) || !Number.isInteger(input.quantity)) return "La quantité doit être un nombre entier d'actions.";
  for (const [v, label] of [
    [input.buyFeesPct, "Les frais d'achat"],
    [input.sellFeesPct, "Les frais de vente"],
    [input.taxPct, "L'impôt"],
  ] as const) {
    if (!(v >= 0) || v >= 100) return `${label} doivent être compris entre 0 et 100 %.`;
  }
  if (!(input.dividendsPerShare >= 0)) return "Les dividendes ne peuvent pas être négatifs.";
  return null;
}

export function capitalGainAt(input: CapitalGainInput, sellPrice: number): CapitalGainResult {
  const cost = input.buyPrice * input.quantity * (1 + input.buyFeesPct / 100);
  const proceeds = sellPrice * input.quantity * (1 - input.sellFeesPct / 100);
  const grossGain = proceeds - cost;
  const tax = grossGain > 0 ? grossGain * (input.taxPct / 100) : 0;
  const netGain = grossGain - tax;
  const dividends = input.dividendsPerShare * input.quantity;
  const totalGain = netGain + dividends;
  return { sellPrice, cost, proceeds, grossGain, tax, netGain, dividends, totalGain, returnPct: cost > 0 ? (totalGain / cost) * 100 : 0 };
}

/** Cours de vente à partir duquel l'opération ne perd plus d'argent (hors dividendes). */
export function breakEvenPrice(input: Pick<CapitalGainInput, "buyPrice" | "buyFeesPct" | "sellFeesPct">): number {
  return (input.buyPrice * (1 + input.buyFeesPct / 100)) / (1 - input.sellFeesPct / 100);
}

/** Scénarios de variation du cours de vente par rapport au cours d'achat (en %) */
export const SCENARIOS = [-30, -20, -10, 0, 10, 20, 30, 50, 100] as const;

export function capitalGainScenarios(input: CapitalGainInput, scenarios: readonly number[] = SCENARIOS): (CapitalGainResult & { changePct: number })[] {
  return scenarios.map((changePct) => ({ changePct, ...capitalGainAt(input, input.buyPrice * (1 + changePct / 100)) }));
}
