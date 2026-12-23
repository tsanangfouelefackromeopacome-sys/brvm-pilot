"use server";

import { revalidatePath } from "next/cache";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { syncBrvmDividends } from "@/server/jobs/dividends-sync";
import { collectOfficialNews } from "@/server/jobs/official-news";
import type { ActionResult } from "../types";

const OFFICIAL_CODES = ["brvm_publications", "amf_umoa", "brvm_dividendes"] as const;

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

/** Lance tout de suite une lecture des dividendes publiés par la BRVM (mêmes règles que les passages planifiés). */
export async function runDividendsSyncAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  const limit = rateLimit(`dividends-sync:${ctx.userId}`, 4, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant une nouvelle lecture." };
  try {
    // Lecture courte depuis l'administration (le reste est repris par les passages planifiés)
    const r = await syncBrvmDividends(createServiceClient(), new Date().toISOString().slice(0, 10), { budgetMs: 50_000 });
    for (const p of ["/dividendes", "/tableau-de-bord", "/admin/sources", "/admin/notifications"]) revalidatePath(p);
    if (r.error) return { ok: false, error: `Dividendes : ${r.error}` };
    const parts = [
      `${r.added} nouveau(x) dividende(s), ${r.updated} mis à jour (pages lues : ${r.pages.join(", ")})`,
      r.historyDone ? "historique complet" : "historique en cours de reprise",
      r.notices.read ? `${r.notices.read} avis officiel(s) lu(s) par l'IA, ${r.notices.enriched} complété(s) (brut, net, IRVM)` : null,
      r.notices.error ? `Avis : ${r.notices.error}` : null,
      r.splitsAdded !== null ? `fractionnements vérifiés${r.splitsAdded ? ` (${r.splitsAdded} nouveau(x))` : ""}` : null,
      r.splitsError ? `Fractionnements : ${r.splitsError}` : null,
      r.unmatched.length ? `Émetteur(s) non reconnu(s) : ${r.unmatched.join(", ")}` : null,
    ].filter(Boolean);
    return { ok: true, message: parts.join(" · ") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Lecture impossible." };
  }
}
