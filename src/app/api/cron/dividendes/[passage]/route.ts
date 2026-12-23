import { todayISO } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { syncBrvmDividends } from "@/server/jobs/dividends-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Dividendes publiés par la BRVM (brvm.org, « Paiement de dividendes »), plusieurs fois par
 * jour (voir vercel.json). Chaque passage relit les annonces récentes, reprend une page
 * d'historique et fait lire quelques avis officiels par l'IA (brut, net, IRVM).
 * `passage` (1 à 24) ne sert qu'à distinguer les tâches planifiées.
 */
export async function GET(request: Request, ctx: { params: Promise<{ passage: string }> }) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (!/^([1-9]|1[0-9]|2[0-4])$/.test(passage)) return Response.json({ error: "Passage inconnu." }, { status: 404 });
  try {
    const result = await syncBrvmDividends(createServiceClient(), todayISO());
    return Response.json({ passage, ...result }, { status: result.error ? 502 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ passage, error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
