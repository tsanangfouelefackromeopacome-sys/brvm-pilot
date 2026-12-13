import { todayISO } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/admin";
import { verifyCronRequest } from "@/server/jobs/auth";
import { ensureQuoteOfTheDay } from "@/server/jobs/daily-quote";
import { sendDailyQuote, sendDividendAlerts, sendSubscriptionReminders } from "@/server/jobs/notifications";
import { dayNumber } from "@/server/queries/content";
import { redactErrorMessage } from "@/lib/security/redact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tâche du matin : nouvelle citation du jour et sa diffusion, alertes dividendes, rappels d'échéance et expiration des abonnements. */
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
  // Nouvelle citation du jour (IA ou réserve), puis diffusion
  await run("nouvelle_citation", () => ensureQuoteOfTheDay(db, today, dayNumber(today)));
  await run("citation_du_jour", () => sendDailyQuote(db, today));
  await run("alertes_dividendes", () => sendDividendAlerts(db, today));
  await run("abonnements_echeances", () => sendSubscriptionReminders(db));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
