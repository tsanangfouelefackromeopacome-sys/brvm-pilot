/** Séries du graphique d'évolution du portefeuille (légende et tracé). */
export const PORTFOLIO_SERIES = [
  { key: "marketValue", label: "Valeur de marché", color: "var(--chart-1)" },
  { key: "costBasis", label: "Coût de revient", color: "var(--chart-2)" },
] as const;

export type PortfolioPoint = { date: string; marketValue: number; costBasis: number };
