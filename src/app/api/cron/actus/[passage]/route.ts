import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { collectOfficialNews } from "@/server/jobs/official-news";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Collecte des publications officielles (brvm.org, amf-umoa.org), chaque heure de
 * 6 h à 21 h (heure d'Abidjan, voir vercel.json). Chaque passage lit les communiqués
 * de la BRVM et une autre rubrique à tour de rôle, en respectant 10 s entre deux pages.
 * `passage` (1 à 24) ne sert qu'à distinguer les tâches planifiées et choisir la rubrique.
 */
export async function GET(request: Request, ctx: { params: Promise<{ passage: string }> }) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (!/^([1-9]|1[0-9]|2[0-4])$/.test(passage)) return Response.json({ error: "Passage inconnu." }, { status: 404 });
  try {
    const result = await collectOfficialNews(createServiceClient(), Number(passage));
    const failed = Boolean(result.brvm.error && result.amf.error);
    return Response.json({ passage, ...result }, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ passage, error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
