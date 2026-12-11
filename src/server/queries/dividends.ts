import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface DividendAnnouncement {
  id: string;
  securityId: string;
  symbol: string;
  companyName: string;
  fiscalYear: number;
  amountPerShare: number;
  exDate: string | null;
  paymentDate: string | null;
  status: "estime" | "annonce" | "verse";
  sourceType: "source_verifiee" | "saisie_manuelle" | "demo";
  sourceLabel: string;
  sourceUrl: string | null;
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
    amountPerShare: d.amount_per_share,
    exDate: d.ex_date,
    paymentDate: d.payment_date,
    status: d.status as DividendAnnouncement["status"],
    sourceType: d.source_type as DividendAnnouncement["sourceType"],
    sourceLabel: d.source_label,
    sourceUrl: d.source_url,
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
