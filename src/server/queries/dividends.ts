import "server-only";
import { perShareAmounts, type PerShareAmounts } from "@/lib/finance/dividends";
import { perShareFactorSince, splitsLabelSince, type SplitEvent } from "@/lib/finance/splits";
import { createClient } from "@/lib/supabase/server";
import type { ReferenceEvent } from "@/lib/tools/price-limits";

export interface DividendAnnouncement {
  id: string;
  securityId: string;
  symbol: string;
  companyName: string;
  fiscalYear: number;
  /** Brut, net et IRVM par action (montant manquant déduit du taux quand il est connu) */
  amounts: PerShareAmounts;
  /** Montant annoncé dans une autre monnaie (ex. « 0,16 cents de dollars »), sans contre-valeur FCFA */
  amountNote: string | null;
  exDate: string | null;
  paymentDate: string | null;
  status: "estime" | "annonce" | "verse";
  sourceType: "source_verifiee" | "saisie_manuelle" | "demo";
  sourceLabel: string;
  sourceUrl: string | null;
  /** Date de l'avis officiel de la BRVM */
  noticeDate: string | null;
  /**
   * Fractionnement survenu depuis le détachement : coefficient pour exprimer le montant par action
   * actuelle (0,1 pour un 10 pour 1) et libellé de l'opération. Null s'il n'y en a pas eu.
   */
  split: { factor: number; label: string } | null;
}

const num = (v: number | string | null) => (v === null ? null : Number(v));

/** Montant par action servant au rendement et aux estimations : le net publié, sinon le brut. */
export function referencePerShare(a: PerShareAmounts): number | null {
  return a.net ?? a.gross;
}

/** Même montant exprimé par action actuelle (ajusté des fractionnements survenus depuis), pour le comparer au cours du jour. */
export function currentSharePerShare(d: Pick<DividendAnnouncement, "amounts" | "split">): number | null {
  const ref = referencePerShare(d.amounts);
  return ref === null ? null : Math.round(ref * (d.split?.factor ?? 1) * 10_000) / 10_000;
}

/** Fractionnements et regroupements publiés par la BRVM, par titre. */
export async function getStockSplits(): Promise<Map<string, SplitEvent[]>> {
  const supabase = await createClient();
  const { data } = await supabase.from("stock_splits").select("security_id, split_date, new_shares, old_shares").order("split_date");
  const map = new Map<string, SplitEvent[]>();
  for (const s of data ?? []) map.set(s.security_id, [...(map.get(s.security_id) ?? []), { date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }]);
  return map;
}

/**
 * Détachements de dividende et fractionnements datés après `after`, par titre : le cours de
 * référence de ces séances est ajusté par la BRVM (fourchette de cours).
 */
export async function getUpcomingReferenceEvents(after: string): Promise<Map<string, ReferenceEvent[]>> {
  const supabase = await createClient();
  const [{ data: divs }, { data: splits }] = await Promise.all([
    supabase.from("dividends").select("security_id, ex_date").gt("ex_date", after),
    supabase.from("stock_splits").select("security_id, split_date").gt("split_date", after),
  ]);
  const map = new Map<string, ReferenceEvent[]>();
  const add = (id: string, e: ReferenceEvent) => map.set(id, [...(map.get(id) ?? []), e]);
  for (const d of divs ?? []) if (d.ex_date) add(d.security_id, { date: d.ex_date, kind: "dividende" });
  for (const s of splits ?? []) add(s.security_id, { date: s.split_date, kind: "fractionnement" });
  return map;
}

export async function getDividendAnnouncements(splitsBySecurity?: Map<string, SplitEvent[]>): Promise<DividendAnnouncement[]> {
  const supabase = await createClient();
  const [{ data }, splits] = await Promise.all([
    supabase
      .from("dividends")
      .select("*, securities(symbol, companies(name))")
      .order("payment_date", { ascending: true, nullsFirst: false })
      .limit(1000),
    splitsBySecurity ? Promise.resolve(splitsBySecurity) : getStockSplits(),
  ]);
  const splitOf = (securityId: string, date: string | null) => {
    const list = splits.get(securityId) ?? [];
    const factor = perShareFactorSince(list, date);
    const label = splitsLabelSince(list, date);
    return factor !== 1 && label ? { factor, label } : null;
  };
  return (data ?? []).map((d) => ({
    id: d.id,
    securityId: d.security_id,
    symbol: d.securities?.symbol ?? "?",
    companyName: d.securities?.companies?.name ?? "",
    fiscalYear: d.fiscal_year,
    amounts: perShareAmounts(num(d.amount_per_share), num(d.net_amount_per_share), num(d.withholding_rate)),
    amountNote: d.amount_note,
    exDate: d.ex_date,
    paymentDate: d.payment_date,
    status: d.status as DividendAnnouncement["status"],
    sourceType: d.source_type as DividendAnnouncement["sourceType"],
    sourceLabel: d.source_label,
    sourceUrl: d.source_url,
    noticeDate: d.notice_date,
    split: splitOf(d.security_id, d.ex_date ?? d.payment_date),
  }));
}

export const SOURCE_TYPE_LABEL: Record<DividendAnnouncement["sourceType"], string> = {
  source_verifiee: "Source vérifiée",
  saisie_manuelle: "Saisie manuelle",
  demo: "Démonstration (fictif)",
};

export const DIVIDEND_STATUS_LABEL: Record<DividendAnnouncement["status"], string> = {
  estime: "Estimé",
  annonce: "Annoncé",
  verse: "Versé",
};
