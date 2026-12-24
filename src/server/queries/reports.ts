import "server-only";
import { cache } from "react";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { REPORT_SLUG_RE } from "@/lib/market/reports";
import type { Database } from "@/lib/supabase/database.types";
import { publicSupabaseEnv } from "@/lib/supabase/public-env";
import { createClient } from "@/lib/supabase/server";

export type MarketReport = Database["public"]["Tables"]["market_reports"]["Row"];

const LIST_COLUMNS = "id, kind, slug, period_start, period_end, title, provisional, status, updated_at, data";

/** Client sans session : uniquement les bilans publiés (pages publiques, images, plan du site). */
export function anonReportsClient() {
  const { url, key } = publicSupabaseEnv();
  return createAnonClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Un bilan : publié, ou masqué pour l'aperçu de l'administrateur (règles d'accès de la base). */
export const getReport = cache(async (slug: string): Promise<MarketReport | null> => {
  if (!REPORT_SLUG_RE.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("market_reports").select("*").eq("slug", slug).maybeSingle();
  return data;
});

/** Bilan publié, lu sans session (page de partage publique). */
export const getPublishedReport = cache(async (slug: string): Promise<MarketReport | null> => {
  if (!REPORT_SLUG_RE.test(slug)) return null;
  const { data } = await anonReportsClient().from("market_reports").select("*").eq("slug", slug).eq("status", "publie").maybeSingle();
  return data;
});

/** Derniers bilans publiés, du plus récent au plus ancien. */
export async function listReports(kind: "seance" | "mois", limit = 30) {
  const supabase = await createClient();
  const { data } = await supabase.from("market_reports").select(LIST_COLUMNS).eq("kind", kind).eq("status", "publie").order("period_end", { ascending: false }).limit(limit);
  return data ?? [];
}

/** Bilans précédent et suivant de même type (navigation d'une séance à l'autre). */
export async function adjacentReports(report: Pick<MarketReport, "kind" | "period_end">) {
  const supabase = await createClient();
  const base = () => supabase.from("market_reports").select("slug, title, period_end").eq("kind", report.kind).eq("status", "publie");
  const [prev, next] = await Promise.all([
    base().lt("period_end", report.period_end).order("period_end", { ascending: false }).limit(1).maybeSingle(),
    base().gt("period_end", report.period_end).order("period_end", { ascending: true }).limit(1).maybeSingle(),
  ]);
  return { prev: prev.data, next: next.data };
}
