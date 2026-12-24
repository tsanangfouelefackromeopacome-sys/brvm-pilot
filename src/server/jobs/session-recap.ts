import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateLong, todayISO } from "@/lib/format";
import { reportImagePath, reportPath } from "@/lib/market/reports";
import { buildSessionRecap, recapNotificationBody } from "@/lib/market/session-recap";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import { dayNumber } from "@/server/queries/content";
import { deliverPush } from "@/server/push";
import { ensureRecentDailyReports, refreshDailyReport } from "./market-reports";
import { insertInChunks, recipients, subscriptionsOf } from "./notifications";

type Service = SupabaseClient<Database>;

export const RECAP_LINK = "/tableau-de-bord#bilan";

/** Variation du premier indice (BRVM Composite) à la date de la séance, données réelles uniquement. */
async function leadIndex(db: Service, sessionDate: string) {
  const { data: index } = await db.from("market_indices").select("id, name").order("position").limit(1).maybeSingle();
  if (!index) return null;
  const { data: values } = await db
    .from("market_index_values")
    .select("value_date, value, change_pct")
    .eq("index_id", index.id)
    .eq("is_demo", false)
    .lte("value_date", sessionDate)
    .order("value_date", { ascending: false })
    .limit(2);
  const [last, prev] = values ?? [];
  if (!last || last.value_date !== sessionDate) return null;
  // Variation officielle (BOC) en priorité, sinon calculée sur la séance précédente
  if (last.change_pct !== null) return { name: index.name, changePct: last.change_pct };
  if (!prev?.value) return null;
  return { name: index.name, changePct: Math.round(((last.value - prev.value) / prev.value) * 10000) / 100 };
}


/**
 * Notification du soir : une seule par séance, uniquement pour des cotations réelles
 * (jamais pour les données de démonstration) et récentes. Notification dans
 * l'application pour chaque membre qui l'a activée, plus une notification sur
 * ses appareils s'il les a autorisés. La notification ouvre le bilan en image de la séance
 * (créé ou mis à jour ici, chiffres officiels du BOC dès leur arrivée) ; à défaut, le tableau de bord.
 */
export async function announceSessionRecap(db: Service, today: string = todayISO()) {
  const { data: last, error } = await db
    .from("market_prices")
    .select("price_date")
    .eq("is_demo", false)
    .order("price_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`cotations : ${error.message}`);
  if (!last) return { skipped: "aucune cotation réelle (mode démonstration)", sent: 0 };
  const sessionDate = last.price_date;
  if (dayNumber(today) - dayNumber(sessionDate) > 3) return { skipped: "dernière séance trop ancienne", sent: 0 };

  // Bilan en image : un échec ne doit jamais empêcher la notification du soir
  let report: Awaited<ReturnType<typeof refreshDailyReport>> = null;
  let reportError: string | undefined;
  try {
    report = await refreshDailyReport(db, sessionDate);
    await ensureRecentDailyReports(db, today, 10);
  } catch (e) {
    reportError = e instanceof Error ? redactErrorMessage(e.message) : "échec";
    console.error("[bilan en image]", reportError);
  }
  const published = report?.status === "publie" ? report : null;

  const title = `Bilan de la séance du ${formatDateLong(sessionDate)}`;
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("kind", "bilan_seance").eq("title", title);
  if (count) return { skipped: "séance déjà annoncée", sent: 0, report: report?.slug ?? reportError ?? null };

  const { data: rows, error: quotesError } = await db
    .from("latest_quotes")
    .select("security_id, symbol, company_name, price_date, close, previous_close, change_pct, traded_value, is_demo")
    .eq("price_date", sessionDate)
    .eq("is_demo", false);
  if (quotesError) throw new Error(`cotations : ${quotesError.message}`);
  const recap = buildSessionRecap(
    (rows ?? []).map((r) => ({
      securityId: r.security_id!,
      symbol: r.symbol!,
      companyName: r.company_name!,
      priceDate: r.price_date,
      close: r.close,
      previousClose: r.previous_close,
      changePct: r.change_pct,
      tradedValue: r.traded_value,
      isDemo: Boolean(r.is_demo),
    })),
  );
  if (recap.listed === 0) return { skipped: "aucune cotation pour la séance", sent: 0 };

  const link = published ? reportPath(published.slug) : RECAP_LINK;
  const body = recapNotificationBody(recap, await leadIndex(db, sessionDate), published ? "Touchez pour voir le bilan en image." : undefined);
  const ids = await recipients(db, "bilan_du_soir");
  await insertInChunks(db, ids.map((user_id) => ({ user_id, kind: "bilan_seance" as const, title, body, link })));

  const push = await deliverPush(await subscriptionsOf(db, ids), { title, body, url: link, tag: "bilan-seance", ...(published && { image: reportImagePath(published) }) });
  if (push.gone.length) await db.from("push_subscriptions").delete().in("id", push.gone);
  if (published) await db.from("market_reports").update({ notified_at: new Date().toISOString() }).eq("id", published.id);
  return {
    session: sessionDate,
    sent: ids.length,
    report: published?.slug ?? reportError ?? null,
    push: { sent: push.sent, failed: push.failed, removed: push.gone.length, configured: push.configured },
  };
}
