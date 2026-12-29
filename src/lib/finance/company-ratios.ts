/**
 * Ratios usuels tirés des comptes annuels publiés :
 *   - évolution sur un an = valeur de l'exercice ÷ valeur de l'exercice précédent − 1
 *     (non calculée si l'exercice précédent manque ou si sa valeur est nulle ou négative) ;
 *   - marge nette = résultat net ÷ chiffre d'affaires (PNB pour une banque) ;
 *   - rentabilité des capitaux propres = résultat net ÷ capitaux propres de fin d'exercice ;
 *   - bénéfice par action = résultat net ÷ nombre d'actions de l'exercice.
 */
export interface FinancialYear {
  fiscal_year: number;
  revenue: number | null;
  net_income: number | null;
  equity: number | null;
  shares_outstanding: number | null;
}

export interface FinancialRatios {
  revenueChangePct: number | null;
  netIncomeChangePct: number | null;
  netMarginPct: number | null;
  roePct: number | null;
  eps: number | null;
}

const change = (current: number | null, previous: number | null | undefined) =>
  current !== null && previous != null && previous > 0
    ? (current / previous - 1) * 100
    : null;

export function financialRatios(
  rows: FinancialYear[],
): Map<number, FinancialRatios> {
  const byYear = new Map(rows.map((r) => [r.fiscal_year, r]));
  return new Map(
    rows.map((r) => {
      const prev = byYear.get(r.fiscal_year - 1);
      return [
        r.fiscal_year,
        {
          revenueChangePct: change(r.revenue, prev?.revenue),
          netIncomeChangePct: change(r.net_income, prev?.net_income),
          netMarginPct:
            r.revenue && r.revenue > 0 && r.net_income !== null
              ? (r.net_income / r.revenue) * 100
              : null,
          roePct:
            r.equity && r.equity > 0 && r.net_income !== null
              ? (r.net_income / r.equity) * 100
              : null,
          eps:
            r.shares_outstanding &&
            r.shares_outstanding > 0 &&
            r.net_income !== null
              ? Math.round((r.net_income / r.shares_outstanding) * 100) / 100
              : null,
        },
      ];
    }),
  );
}
