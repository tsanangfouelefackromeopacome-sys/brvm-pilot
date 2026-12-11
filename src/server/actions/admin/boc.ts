"use server";

import { revalidatePath } from "next/cache";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { getAdminContext } from "@/server/admin/guard";
import { importLatestBoc } from "@/server/jobs/boc-import";
import { announceSessionRecap } from "@/server/jobs/session-recap";
import type { ActionResult } from "../types";

/** Lance tout de suite l'import du BOC (même traitement que les passages planifiés). */
export async function runBocImportAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  const limit = rateLimit(`boc-import:${ctx.userId}`, 4, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant un nouvel essai." };
  try {
    const db = createServiceClient();
    const result = await importLatestBoc(db, { trigger: "administrateur" });
    if (result.imported.length) await announceSessionRecap(db).catch(() => null);
    revalidatePath("/admin/sources");
    if (result.outcome === "erreur" || result.outcome === "format_inconnu") return { ok: false, error: result.message };
    return { ok: true, message: result.message };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Import impossible." };
  }
}
