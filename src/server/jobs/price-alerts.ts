import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertHit, alertNotification, type AlertKind, type PriceAlert } from "@/lib/market/alerts";
import { isProvisionalSource } from "@/lib/market/session-source";
import type { SplitEvent } from "@/lib/finance/splits";
import type { Database } from "@/lib/supabase/database.types";
import { deliverPush } from "@/server/push";
import { insertInChunks, subscriptionsOf } from "./notifications";

type Service = SupabaseClient<Database>;

/**
 * Contrôle des alertes de cours, lancé après chaque import des cours (BOC ou cours provisoires).
 * Compare la dernière séance réelle aux alertes actives créées avant elle. Chaque alerte n'est
 * déclenchée qu'une fois : la mise à jour « triggered_at is null » garantit qu'un passage
 * concurrent ne renvoie pas la même notification.
 */
export async function checkPriceAlerts(db: Service) {
  const { data: last, error } = await db
    .from("market_prices")
    .select("price_date")
    .eq("is_demo", false)
    .order("price_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`cotations : ${error.message}`);
  if (!last) return { skipped: "aucune cotation réelle (mode démonstration)", triggered: 0 };
  const sessionDate = last.price_date;

  const alerts: { id: string; user_id: string; security_id: string; kind: string; threshold: number; created_session: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: alertsError } = await db
      .from("price_alerts")
      .select("id, user_id, security_id, kind, threshold, created_session")
      .is("triggered_at", null)
      .or(`created_session.is.null,created_session.lt.${sessionDate}`)
      .order("id")
      .range(from, from + 999);
    if (alertsError) throw new Error(`alertes : ${alertsError.message}`);
    alerts.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  if (!alerts.length) return { session: sessionDate, checked: 0, triggered: 0 };

  const securityIds = [...new Set(alerts.map((a) => a.security_id))];
  const [{ data: quotes, error: quotesError }, { data: splitRows }, { data: session }] = await Promise.all([
    db
      .from("market_prices")
      .select("security_id, price_date, close, change_pct, securities(symbol, companies(name))")
      .eq("price_date", sessionDate)
      .eq("is_demo", false)
      .in("security_id", securityIds),
    db.from("stock_splits").select("security_id, split_date, new_shares, old_shares").in("security_id", securityIds),
    db.from("market_sessions").select("source_url").eq("session_date", sessionDate).maybeSingle(),
  ]);
  if (quotesError) throw new Error(`cotations : ${quotesError.message}`);
  const provisional = isProvisionalSource(session?.source_url);
  const splits = new Map<string, SplitEvent[]>();
  for (const s of splitRows ?? []) splits.set(s.security_id, [...(splits.get(s.security_id) ?? []), { date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }]);
  const quoteBySecurity = new Map((quotes ?? []).map((q) => [q.security_id, q]));

  const hits: { alert: (typeof alerts)[number]; title: string; body: string; symbol: string; close: number | null; changePct: number | null }[] = [];
  for (const a of alerts) {
    const q = quoteBySecurity.get(a.security_id);
    if (!q) continue;
    const alert: PriceAlert = { id: a.id, kind: a.kind as AlertKind, threshold: Number(a.threshold), createdSession: a.created_session };
    const quote = { priceDate: q.price_date, close: q.close === null ? null : Number(q.close), changePct: q.change_pct === null ? null : Number(q.change_pct) };
    const list = splits.get(a.security_id) ?? [];
    if (!alertHit(alert, quote, list)) continue;
    const symbol = q.securities?.symbol ?? "";
    const text = alertNotification(alert, { symbol, companyName: q.securities?.companies?.name ?? symbol }, quote, { provisional, splits: list });
    hits.push({ alert: a, ...text, symbol, close: quote.close, changePct: quote.changePct });
  }
  if (!hits.length) return { session: sessionDate, checked: alerts.length, triggered: 0 };

  // Marquage d'abord (une seule fois par alerte), notification ensuite pour les seules alertes marquées ici
  const marked = new Set<string>();
  for (const h of hits) {
    const { data } = await db
      .from("price_alerts")
      .update({ triggered_at: new Date().toISOString(), triggered_session: sessionDate, triggered_price: h.close, triggered_change_pct: h.changePct })
      .eq("id", h.alert.id)
      .is("triggered_at", null)
      .select("id");
    if (data?.length) marked.add(h.alert.id);
  }
  const sent = hits.filter((h) => marked.has(h.alert.id));
  await insertInChunks(
    db,
    sent.map((h) => ({ user_id: h.alert.user_id, kind: "alerte_cours" as const, title: h.title, body: h.body, link: `/marche/${h.symbol}` })),
  );

  let pushed = 0;
  for (const h of sent) {
    const push = await deliverPush(await subscriptionsOf(db, [h.alert.user_id]), { title: h.title, body: h.body, url: `/marche/${h.symbol}`, tag: `alerte-${h.alert.id}` });
    pushed += push.sent;
    if (push.gone.length) await db.from("push_subscriptions").delete().in("id", push.gone);
  }
  return { session: sessionDate, checked: alerts.length, triggered: sent.length, pushed };
}
