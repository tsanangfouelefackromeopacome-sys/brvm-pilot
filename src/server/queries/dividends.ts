import "server-only";
import { perShareAmounts, type PerShareAmounts } from "@/lib/finance/dividends";
import { createClient } from "@/lib/supabase/server";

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
}

const num = (v: number | string | null) => (v === null ? null : Number(v));

/** Montant par action servant au rendement et aux estimations : le net publié, sinon le brut. */
export function referencePerShare(a: PerShareAmounts): number | null {
  return a.net ?? a.gross;
}

export async function getDividendAnnouncements(): Promise<DividendAnnouncement[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("dividends")
    .select("*, securities(symbol, companies(name))")
    .order("payment_date", { ascending: true, nullsFirst: false })
    .limit(1000);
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
