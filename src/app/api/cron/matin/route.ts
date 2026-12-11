import { todayISO } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/admin";
import { verifyCronRequest } from "@/server/jobs/auth";
import { sendDailyQuote, sendDividendAlerts } from "@/server/jobs/notifications";
import { redactErrorMessage } from "@/lib/security/redact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tâche du matin : citation du jour, alertes dividendes, expiration des abonnements. */
export async function GET(request: Request) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const db = createServiceClient();
  const today = todayISO();
  const report: Record<string, unknown> = { date: today };
  const run = async (name: string, fn: () => Promise<unknown>) => {
    try {
      report[name] = await fn();
    } catch (error) {
      console.error(`[cron:${name}]`, error);
      report[name] = { error: error instanceof Error ? redactErrorMessage(error.message) : "échec" };
    }
  };
  await run("citation_du_jour", () => sendDailyQuote(db, today));
  await run("alertes_dividendes", () => sendDividendAlerts(db, today));
  await run("abonnements_expires", async () => {
    const { data, error } = await db.rpc("expire_subscriptions");
    if (error) throw new Error(error.message);
    return { expired: data };
  });
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
