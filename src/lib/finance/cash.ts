/**
 * Solde d'espèces d'un compte titres, comme sur le relevé espèces d'une SGI :
 *   solde de départ + dépôts − retraits − frais du compte
 *   − achats (montant + frais de courtage)
 *   + ventes (montant − frais de courtage)
 *   + dividendes nets perçus (après retenue à la source).
 *
 * Point de départ :
 *   - avec un solde de départ (solde du relevé à la fin d'une journée), seules les opérations
 *     datées du lendemain ou après sont comptées ; celles d'avant sont déjà dans ce solde ;
 *   - sinon, le suivi commence au premier mouvement d'espèces enregistré (même jour compris).
 * Les calculs se font en centimes pour éviter les arrondis. Un fractionnement d'actions ne
 * change aucun montant payé ou reçu : les opérations sont lues telles que saisies.
 */
import { transactionAmounts } from "./transaction-amounts";

export type CashKind = "solde_depart" | "depot" | "retrait" | "frais";

export const CASH_KIND_LABELS: Record<CashKind, string> = {
  solde_depart: "Solde de départ",
  depot: "Dépôt",
  retrait: "Retrait",
  frais: "Frais du compte",
};

export interface CashMovementInput {
  kind: CashKind;
  date: string;
  amount: number;
}

export interface CashTradeInput {
  side: "achat" | "vente";
  date: string;
  quantity: number;
  unitPrice: number;
  fees: number;
}

export interface CashDividendInput {
  date: string;
  net: number;
}

export interface CashSummary {
  start: {
    date: string;
    kind: "solde_depart" | "premier_mouvement";
    amount: number;
  };
  deposits: number;
  withdrawals: number;
  accountFees: number;
  /** Achats, frais de courtage compris */
  buys: number;
  /** Ventes, nettes des frais de courtage */
  sells: number;
  dividends: number;
  balance: number;
  /** Opérations et mouvements antérieurs au point de départ, non comptés */
  ignored: number;
  /** Premier jour où le solde calculé passe sous zéro (une opération manque sans doute) */
  firstNegative: { date: string; balance: number } | null;
}

const cents = (n: number) => Math.round(n * 100);

/** Null si aucun mouvement d'espèces n'est enregistré (suivi des espèces non commencé). */
export function cashSummary(
  movements: CashMovementInput[],
  trades: CashTradeInput[],
  dividends: CashDividendInput[],
): CashSummary | null {
  if (!movements.length) return null;
  const opening = movements.find((m) => m.kind === "solde_depart");
  const startDate = opening
    ? opening.date
    : movements.reduce(
        (min, m) => (m.date < min ? m.date : min),
        movements[0].date,
      );
  // Avec un solde de départ, la journée du départ est déjà comprise dans ce solde
  const counted = (date: string) =>
    opening ? date > startDate : date >= startDate;

  const totals = {
    deposits: 0,
    withdrawals: 0,
    accountFees: 0,
    buys: 0,
    sells: 0,
    dividends: 0,
  };
  const byDate = new Map<string, number>();
  const add = (date: string, delta: number) =>
    byDate.set(date, (byDate.get(date) ?? 0) + delta);
  let ignored = 0;

  for (const m of movements) {
    if (m.kind === "solde_depart") continue;
    if (!counted(m.date)) {
      ignored++;
      continue;
    }
    const c = cents(m.amount);
    if (m.kind === "depot") totals.deposits += c;
    else if (m.kind === "retrait") totals.withdrawals += c;
    else totals.accountFees += c;
    add(m.date, m.kind === "depot" ? c : -c);
  }
  for (const t of trades) {
    if (!counted(t.date)) {
      ignored++;
      continue;
    }
    const c = cents(
      transactionAmounts(t.side, t.quantity, t.unitPrice, t.fees).total,
    );
    if (t.side === "achat") totals.buys += c;
    else totals.sells += c;
    add(t.date, t.side === "achat" ? -c : c);
  }
  for (const d of dividends) {
    if (!counted(d.date)) {
      ignored++;
      continue;
    }
    const c = cents(d.net);
    totals.dividends += c;
    add(d.date, c);
  }

  // Solde jour par jour (les mouvements d'une même journée sont additionnés avant le contrôle)
  const openingCents = opening ? cents(opening.amount) : 0;
  let running = openingCents;
  let firstNegative: CashSummary["firstNegative"] = null;
  for (const date of [...byDate.keys()].sort()) {
    running += byDate.get(date)!;
    if (running < 0 && !firstNegative)
      firstNegative = { date, balance: running / 100 };
  }

  return {
    start: {
      date: startDate,
      kind: opening ? "solde_depart" : "premier_mouvement",
      amount: openingCents / 100,
    },
    deposits: totals.deposits / 100,
    withdrawals: totals.withdrawals / 100,
    accountFees: totals.accountFees / 100,
    buys: totals.buys / 100,
    sells: totals.sells / 100,
    dividends: totals.dividends / 100,
    balance: running / 100,
    ignored,
    firstNegative,
  };
}

/** Somme des soldes de plusieurs portefeuilles (vue « Tous les portefeuilles »). */
export function sumCash(list: CashSummary[]) {
  const total = (
    k:
      | "deposits"
      | "withdrawals"
      | "accountFees"
      | "buys"
      | "sells"
      | "dividends"
      | "balance",
  ) => list.reduce((s, x) => s + cents(x[k]), 0) / 100;
  return {
    opening: list.reduce((s, x) => s + cents(x.start.amount), 0) / 100,
    deposits: total("deposits"),
    withdrawals: total("withdrawals"),
    accountFees: total("accountFees"),
    buys: total("buys"),
    sells: total("sells"),
    dividends: total("dividends"),
    balance: total("balance"),
    ignored: list.reduce((s, x) => s + x.ignored, 0),
  };
}
