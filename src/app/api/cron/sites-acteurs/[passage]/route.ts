import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { verifyCronRequest } from "@/server/jobs/auth";
import { checkActorWebsites } from "@/server/jobs/actor-links";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Contrôle hebdomadaire des sites des acteurs agréés, le lundi (voir vercel.json). Le second
 * passage, une heure plus tard, ne reprend que les sites que le premier n'a pas eu le temps de
 * contrôler. Les liens en panne apparaissent dans Administration > Acteurs agréés.
 */
export async function GET(request: Request, ctx: { params: Promise<{ passage: string }> }) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (passage !== "1" && passage !== "2") return Response.json({ error: "Passage inconnu." }, { status: 404 });
  try {
    const result = await checkActorWebsites(createServiceClient());
    revalidatePath("/admin/acteurs");
    revalidatePath("/admin");
    return Response.json({ passage, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ passage, error: error instanceof Error ? redactErrorMessage(error.message) : "échec" }, { status: 500 });
  }
}
