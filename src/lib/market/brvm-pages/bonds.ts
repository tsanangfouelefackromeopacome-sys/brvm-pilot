import { parseFrNumber } from "@/lib/market/boc/parse";
import { BOND_SYMBOL_PATTERN } from "@/lib/market/bonds";
import { htmlTables, PagesFormatError, parseSessionHeader } from "./parse";

/**
 * Page publique « Cours obligations » de brvm.org (https://www.brvm.org/fr/cours-obligations/0).
 * Elle liste toutes les obligations connues de la BRVM, y compris celles déjà remboursées,
 * avec le cours affiché, le coupon couru et le dernier coupon payé. Elle sert à tenir les
 * obligations à jour entre deux Bulletins Officiels de la Cote et à repérer une nouvelle cotation.
 */

export const BRVM_BONDS_PAGE = "https://www.brvm.org/fr/cours-obligations/0";

const HEADER = ["Code obligation", "Nom", "Date émission", "Date maturité", "Cours du jour en valeur", "Coupon Couru", "Dernier paiement (Date/Valeur du coupon)"];

export interface PageBond {
  symbol: string;
  name: string;
  /** Colonne « Date émission » de brvm.org */
  issueDate: string | null;
  /** Colonne « Date maturité » (souvent vide) */
  maturityDate: string | null;
  /** « Cours du jour en valeur » en FCFA ; absent quand la page affiche 0 */
  price: number | null;
  accruedCoupon: number | null;
  lastCouponDate: string | null;
  lastCouponAmount: number | null;
}

export interface BondsPage {
  date: string;
  closed: boolean;
  bonds: PageBond[];
}

/** « 15/12/2026 » → 2026-12-15 */
function frDate(raw: string, what: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  if (!iso || Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso) {
    throw new PagesFormatError(`${what} : date illisible « ${t} ».`);
  }
  return iso;
}

function amount(raw: string, what: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = parseFrNumber(t);
  if (n === null || n < 0) throw new PagesFormatError(`${what} : nombre illisible « ${t} ».`);
  return n;
}

export function parseBondsPage(html: string): BondsPage {
  const header = parseSessionHeader(html);
  if (!header) throw new PagesFormatError("Page « Obligations » : date de séance introuvable.");
  const table = htmlTables(html).find((t) => t[0]?.length === HEADER.length && t[0].every((h, i) => h === HEADER[i]));
  if (!table) throw new PagesFormatError("Page « Obligations » : tableau attendu introuvable (présentation modifiée ?).");
  const bonds = table.slice(1).map((r): PageBond => {
    if (r.length !== HEADER.length || !BOND_SYMBOL_PATTERN.test(r[0]) || r[1].length < 3) {
      throw new PagesFormatError(`Page « Obligations » : ligne inattendue « ${r.join(" | ").slice(0, 80)} ».`);
    }
    const [symbol, name, issue, maturity, price, accrued, last] = r;
    const lastMatch = last.match(/^(\d{2}\/\d{2}\/\d{4})\s*\/\s*([\d\s ,.]+)$/);
    // « / 0,00 » (ni date ni montant) : aucun coupon encore payé, par exemple une obligation nouvellement cotée
    const noPayment = /^\s*\/\s*0+(?:[,.]0+)?\s*$/.test(last);
    if (last.trim() && !lastMatch && !noPayment) throw new PagesFormatError(`${symbol} : dernier paiement illisible « ${last} ».`);
    const p = amount(price, `${symbol} (cours)`);
    return {
      symbol,
      name: name.replace(/\s+/g, " ").trim(),
      issueDate: frDate(issue, `${symbol} (émission)`),
      maturityDate: frDate(maturity, `${symbol} (maturité)`),
      price: p && p > 0 ? p : null,
      accruedCoupon: amount(accrued, `${symbol} (coupon couru)`),
      lastCouponDate: lastMatch ? frDate(lastMatch[1], `${symbol} (dernier paiement)`) : null,
      lastCouponAmount: lastMatch ? amount(lastMatch[2], `${symbol} (dernier coupon)`) : null,
    };
  });
  if (bonds.length < 100) throw new PagesFormatError(`Page « Obligations » : seulement ${bonds.length} lignes (au moins 100 attendues).`);
  if (new Set(bonds.map((b) => b.symbol)).size !== bonds.length) throw new PagesFormatError("Page « Obligations » : codes en double.");
  return { date: header.date, closed: header.closed, bonds };
}
