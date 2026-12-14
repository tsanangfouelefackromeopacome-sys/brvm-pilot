import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { collectBrvmVideos } from "@/server/jobs/videos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vidéothèque BRVM : recherche des nouvelles vidéos chaque heure. Le plan Hobby de Vercel
 * n'autorise qu'une exécution par jour et par tâche : la tâche est donc déclarée 24 fois
 * dans vercel.json (`passage` 1 à 24, minute 35 de chaque heure). Les flux RSS des chaînes
 * suivies sont lus à chaque passage ; la recherche par l'API YouTube alterne entre deux
 * requêtes selon le passage.
 */
export async function GET(request: Request, ctx: { params: Promise<{ passage: string }> }) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (!/^([1-9]|1[0-9]|2[0-4])$/.test(passage)) return Response.json({ error: "Passage inconnu." }, { status: 404 });
  try {
    const result = await collectBrvmVideos(createServiceClient(), Number(passage) - 1);
    const failed = result.errors.length > 0 && result.channels === 0 && result.added === 0;
    return Response.json({ passage, ...result }, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ passage, error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
