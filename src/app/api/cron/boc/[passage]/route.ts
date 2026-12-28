import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { importLatestBoc } from "@/server/jobs/boc-import";
import { announceSessionRecap } from "@/server/jobs/session-recap";
import { checkPriceAlerts } from "@/server/jobs/price-alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** brvm.org peut mettre plus d'une minute à envoyer un bulletin (voir boc-import.ts). */
export const maxDuration = 300;

/**
 * Import du Bulletin Officiel de la Cote, plusieurs passages par jour (voir vercel.json) :
 * le BOC est publié entre la fin d'après-midi et le lendemain matin selon les jours.
 * Chaque passage ne télécharge que les bulletins pas encore importés.
 * `passage` (1 à 9) ne sert qu'à distinguer les tâches planifiées.
 */
export async function GET(request: Request, ctx: { params: Promise<{ passage: string }> }) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (!/^[1-9]$/.test(passage)) return Response.json({ error: "Passage inconnu." }, { status: 404 });

  const db = createServiceClient();
  try {
    const result = await importLatestBoc(db, { trigger: "planifie" });
    // Notification du soir dès qu'une nouvelle séance réelle est disponible (une seule fois par séance)
    const bilan = result.imported.length ? await announceSessionRecap(db).catch((e: unknown) => ({ error: e instanceof Error ? redactErrorMessage(e.message) : "échec" })) : null;
    // Alertes de cours des membres sur la nouvelle séance (une fois par alerte)
    const alertes = result.imported.length ? await checkPriceAlerts(db).catch((e: unknown) => ({ error: e instanceof Error ? redactErrorMessage(e.message) : "échec" })) : null;
    const failed = result.outcome === "erreur" || result.outcome === "format_inconnu";
    return Response.json({ passage, ...result, bilan, alertes }, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ passage, error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
