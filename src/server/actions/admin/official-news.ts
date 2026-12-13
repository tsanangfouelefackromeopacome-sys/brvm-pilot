"use server";

import { revalidatePath } from "next/cache";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { collectOfficialNews } from "@/server/jobs/official-news";
import type { ActionResult } from "../types";

const OFFICIAL_CODES = ["brvm_publications", "amf_umoa"] as const;

function revalidateAll() {
  for (const p of ["/actualites", "/actualites/societes", "/actualites/agrees", "/tableau-de-bord", "/admin/actualites", "/admin/sources"]) revalidatePath(p);
}

/** Lance tout de suite une collecte (mêmes règles que les passages planifiés). */
export async function runOfficialNewsAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  const limit = rateLimit(`official-news:${ctx.userId}`, 3, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant une nouvelle collecte." };
  try {
    const r = await collectOfficialNews(createServiceClient(), 0);
    revalidateAll();
    const parts = [
      r.brvm.error ? `BRVM : ${r.brvm.error}` : `BRVM : ${r.brvm.added} nouvelle(s) publication(s)`,
      r.amf.error ? `AMF-UMOA : ${r.amf.error}` : `AMF-UMOA : ${r.amf.added} nouvelle(s) publication(s), ${r.amf.actors} acteurs agréés à jour`,
    ];
    if (r.brvm.error && r.amf.error) return { ok: false, error: parts.join(" · ") };
    return { ok: true, message: parts.join(" · ") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Collecte impossible." };
  }
}

/** Active ou suspend la collecte d'une source officielle. */
export async function setOfficialSourceEnabledAction(code: string, enabled: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  if (!(OFFICIAL_CODES as readonly string[]).includes(code)) return { ok: false, error: "Source inconnue." };
  const { data, error } = await ctx.supabase
    .from("data_sources")
    .update({ is_enabled: Boolean(enabled), ...(enabled ? {} : { status: "inactif" as const }) })
    .eq("code", code)
    .select("id, name")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, enabled ? "source_activee" : "source_desactivee", "data_source", data.id, { name: data.name });
  revalidateAll();
  return { ok: true, message: enabled ? "Collecte réactivée." : "Collecte suspendue." };
}
