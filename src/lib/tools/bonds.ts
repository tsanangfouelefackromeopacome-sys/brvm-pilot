/**
 * Échéancier d'une obligation — BRVM PILOT
 *
 * Conventions usuelles des emprunts obligataires de l'UEMOA :
 *  - intérêt d'une période = encours restant dû × taux nominal annuel ÷ nombre de paiements par an ;
 *  - amortissement constant (AC) : le nominal est remboursé par parts égales à chaque échéance ;
 *  - amortissement constant avec différé (ACD) : intérêts seuls pendant le différé,
 *    puis remboursement par parts égales sur les échéances restantes ;
 *  - in fine (IF) : intérêts à chaque échéance, nominal remboursé en totalité à la dernière.
 * L'impôt sur les intérêts (IRVM ou équivalent) dépend du pays et de l'émetteur : il est saisi
 * par l'utilisateur (0 % par défaut), jamais deviné.
 */

export type Amortization = "constant" | "constant_differe" | "in_fine";

export const AMORTIZATION_LABEL: Record<Amortization, string> = {
  constant: "Amortissement constant (AC)",
  constant_differe: "Amortissement constant avec différé (ACD)",
  in_fine: "In fine (IF)",
};

export const PERIODICITY_LABEL: Record<number, string> = {
  1: "Annuelle",
  2: "Semestrielle",
  4: "Trimestrielle",
  12: "Mensuelle",
};

export interface BondInput {
  quantity: number;
  nominal: number;
  ratePct: number;
  years: number;
  amortization: Amortization;
  /** Années de différé (ACD uniquement) */
  deferralYears: number;
  /** Paiements par an : 1, 2, 4 ou 12 */
  periodsPerYear: number;
  /** Date de jouissance AAAA-MM-JJ (facultative) */
  startDate?: string | null;
  /** Impôt sur les intérêts en % (0 par défaut) */
  taxPct: number;
}

export interface BondRow {
  period: number;
  date: string | null;
  outstandingStart: number;
  interestGross: number;
  tax: number;
  interestNet: number;
  principal: number;
  totalNet: number;
  outstandingEnd: number;
}

export interface BondSchedule {
  rows: BondRow[];
  totalInterestGross: number;
  totalTax: number;
  totalInterestNet: number;
  totalPrincipal: number;
  totalReceived: number;
  invested: number;
}

export type BondValidation = { ok: true } | { ok: false; error: string };

export function validateBond(input: BondInput): BondValidation {
  if (!(input.quantity >= 1) || !Number.isInteger(input.quantity)) return { ok: false, error: "Le nombre de titres doit être un entier au moins égal à 1." };
  if (!(input.nominal > 0)) return { ok: false, error: "La valeur nominale doit être positive." };
  if (!(input.ratePct >= 0) || input.ratePct > 30) return { ok: false, error: "Le taux doit être compris entre 0 et 30 %." };
  if (!Number.isInteger(input.years) || input.years < 1 || input.years > 40) return { ok: false, error: "La durée doit être un nombre entier d'années entre 1 et 40." };
  if (![1, 2, 4, 12].includes(input.periodsPerYear)) return { ok: false, error: "Périodicité non prise en charge." };
  if (!(input.taxPct >= 0) || input.taxPct > 100) return { ok: false, error: "L'impôt doit être compris entre 0 et 100 %." };
  if (input.amortization === "constant_differe") {
    if (!Number.isInteger(input.deferralYears) || input.deferralYears < 1 || input.deferralYears >= input.years)
      return { ok: false, error: "Le différé doit être un nombre entier d'années, au moins 1 et inférieur à la durée." };
  }
  if (input.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) return { ok: false, error: "Date de jouissance invalide." };
  return { ok: true };
}

/** Ajoute des mois à une date AAAA-MM-JJ (le jour est ramené à la fin du mois si nécessaire). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function bondSchedule(input: BondInput): BondSchedule {
  const m = input.periodsPerYear;
  const n = input.years * m;
  const deferral = input.amortization === "constant_differe" ? input.deferralYears * m : 0;
  const periodRate = input.ratePct / 100 / m;
  const tax = input.taxPct / 100;
  const q = input.quantity;
  const amortPeriods = n - deferral;

  const rows: BondRow[] = [];
  let outstanding = input.nominal;
  for (let k = 1; k <= n; k++) {
    let principal = 0;
    if (input.amortization === "in_fine") principal = k === n ? outstanding : 0;
    else if (k > deferral) principal = k === n ? outstanding : input.nominal / amortPeriods;
    const interestGross = outstanding * periodRate;
    const taxAmount = interestGross * tax;
    const end = Math.max(0, outstanding - principal);
    rows.push({
      period: k,
      date: input.startDate ? addMonths(input.startDate, (k * 12) / m) : null,
      outstandingStart: outstanding * q,
      interestGross: interestGross * q,
      tax: taxAmount * q,
      interestNet: (interestGross - taxAmount) * q,
      principal: principal * q,
      totalNet: (interestGross - taxAmount + principal) * q,
      outstandingEnd: end * q,
    });
    outstanding = end;
  }

  const sum = (f: (r: BondRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    rows,
    totalInterestGross: sum((r) => r.interestGross),
    totalTax: sum((r) => r.tax),
    totalInterestNet: sum((r) => r.interestNet),
    totalPrincipal: sum((r) => r.principal),
    totalReceived: sum((r) => r.totalNet),
    invested: input.nominal * q,
  };
}

/** Durée de vie moyenne (en années) : moyenne des dates de remboursement pondérée par le capital remboursé. */
export function averageLife(schedule: BondSchedule, periodsPerYear: number): number {
  const total = schedule.totalPrincipal;
  if (!(total > 0)) return 0;
  return schedule.rows.reduce((s, r) => s + (r.period / periodsPerYear) * r.principal, 0) / total;
}

/**
 * Taux de rendement actuariel annuel pour un prix payé par titre, en supposant l'achat
 * à la date de jouissance (pas de coupon couru) et hors frais.
 * Résout prix = Σ flux_k / (1 + y)^k (y : taux par période), puis annualise : (1 + y)^m − 1.
 */
export function yieldToMaturity(schedule: BondSchedule, quantity: number, pricePerTitle: number, periodsPerYear: number): number | null {
  if (!(pricePerTitle > 0) || !(quantity > 0)) return null;
  const flows = schedule.rows.map((r) => r.totalNet / quantity);
  const pv = (y: number) => flows.reduce((s, cf, idx) => s + cf / Math.pow(1 + y, idx + 1), 0);
  let lo = -0.99;
  let hi = 10;
  const f = (y: number) => pv(y) - pricePerTitle;
  if (f(lo) < 0 || f(hi) > 0) return null;
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  const y = (lo + hi) / 2;
  return (Math.pow(1 + y, periodsPerYear) - 1) * 100;
}
