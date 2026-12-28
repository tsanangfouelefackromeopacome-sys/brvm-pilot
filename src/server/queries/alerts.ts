import "server-only";
import type { AlertKind } from "@/lib/market/alerts";
import { createClient } from "@/lib/supabase/server";

export interface PriceAlertItem {
  id: string;
  securityId: string;
  symbol: string;
  companyName: string;
  kind: AlertKind;
  threshold: number;
  referencePrice: number | null;
  createdAt: string;
  triggeredAt: string | null;
  triggeredSession: string | null;
  triggeredPrice: number | null;
  triggeredChangePct: number | null;
}

/** Alertes de cours du membre connecté (RLS : ses alertes uniquement), les actives d'abord. */
export async function getPriceAlerts(securityId?: string): Promise<PriceAlertItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("price_alerts")
    .select("id, security_id, kind, threshold, reference_price, created_at, triggered_at, triggered_session, triggered_price, triggered_change_pct, securities(symbol, companies(name))")
    .order("created_at", { ascending: false })
    .limit(100);
  if (securityId) query = query.eq("security_id", securityId);
  const { data } = await query;
  const num = (v: number | null) => (v === null ? null : Number(v));
  return (data ?? [])
    .map((a) => ({
      id: a.id,
      securityId: a.security_id,
      symbol: a.securities?.symbol ?? "",
      companyName: a.securities?.companies?.name ?? "",
      kind: a.kind as AlertKind,
      threshold: Number(a.threshold),
      referencePrice: num(a.reference_price),
      createdAt: a.created_at,
      triggeredAt: a.triggered_at,
      triggeredSession: a.triggered_session,
      triggeredPrice: num(a.triggered_price),
      triggeredChangePct: num(a.triggered_change_pct),
    }))
    .sort((a, b) => Number(Boolean(a.triggeredAt)) - Number(Boolean(b.triggeredAt)));
}
