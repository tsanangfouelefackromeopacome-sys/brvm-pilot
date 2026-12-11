import { createServiceClient } from "@/lib/supabase/admin";
import { verifyCronRequest } from "@/server/jobs/auth";
import { syncMarketData } from "@/server/jobs/market-sync";
import { syncNewsSources } from "@/server/jobs/news-sync";
import { redactErrorMessage } from "@/lib/security/redact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Synchronisation après la séance :
 *  - cotations depuis le fournisseur officiel/licencié (rien en mode démo) ;
 *  - articles des flux RSS autorisés, importés en brouillon.
 */
export async function GET(request: Request) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const db = createServiceClient();
  const [market, news] = await Promise.allSettled([syncMarketData(db), syncNewsSources(db)]);
  const body = {
    market: market.status === "fulfilled" ? market.value : { error: market.reason instanceof Error ? redactErrorMessage(market.reason.message) : "échec" },
    news: news.status === "fulfilled" ? news.value : { error: news.reason instanceof Error ? redactErrorMessage(news.reason.message) : "échec" },
  };
  const failed = market.status === "rejected" && news.status === "rejected";
  return Response.json(body, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
}
