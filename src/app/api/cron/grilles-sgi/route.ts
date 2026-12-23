import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { syncTariffDecisions } from "@/server/jobs/tariff-decisions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Veille des grilles tarifaires des SGI, le lundi et le jeudi (voir vercel.json) : nouvelles
 * décisions d'homologation publiées par la BRVM, lues par l'IA puis appliquées ou proposées à
 * l'administrateur (Administration > Acteurs agréés).
 */
export async function GET(request: Request) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  try {
    const result = await syncTariffDecisions(createServiceClient());
    if (result.applied) {
      revalidatePath("/outils/frais-sgi", "layout");
      revalidatePath("/actualites/agrees");
    }
    revalidatePath("/admin/acteurs");
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
