"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { MAX_PDF_BYTES, importLatestBoc, importUploadedBoc } from "@/server/jobs/boc-import";
import { announceSessionRecap } from "@/server/jobs/session-recap";
import { checkPriceAlerts } from "@/server/jobs/price-alerts";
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
    if (result.imported.length) {
      await announceSessionRecap(db).catch(() => null);
      await checkPriceAlerts(db).catch(() => null);
    }
    revalidatePath("/admin/sources");
    if (result.outcome === "erreur" || result.outcome === "format_inconnu") return { ok: false, error: result.message };
    return { ok: true, message: result.message };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Import impossible." };
  }
}

// ---------------------------------------------------------------------------
// Import manuel : l'administrateur envoie lui-même le PDF officiel du BOC
// ---------------------------------------------------------------------------

/** Compartiment privé (sans règle d'accès) : seul le serveur y lit, l'envoi passe par un lien signé. */
const UPLOAD_BUCKET = "boc-manuel";
const UPLOAD_PATH_RE = /^manuel\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;
/** Fichiers envoyés mais jamais traités (navigateur fermé) : supprimés après une heure. */
const ORPHAN_MAX_AGE_MS = 60 * 60_000;

const prepareSchema = z.object({
  size: z.number().int().min(1024, "Fichier vide ou trop petit.").max(MAX_PDF_BYTES, "Fichier trop volumineux (20 Mo au maximum)."),
  type: z.string().max(100),
});

/** Étape 1 : lien d'envoi signé, valable pour un seul fichier, délivré après contrôle du rôle administrateur. */
export async function prepareBocUploadAction(input: { size: number; type: string }): Promise<ActionResult<{ path: string; token: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  if (process.env.MARKET_DATA_PROVIDER !== "boc") return { ok: false, error: "Import du BOC désactivé (MARKET_DATA_PROVIDER différent de « boc »)." };
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Fichier refusé." };
  if (parsed.data.type && parsed.data.type !== "application/pdf") return { ok: false, error: "Seuls les fichiers PDF sont acceptés." };
  const limit = rateLimit(`boc-upload:${ctx.userId}`, 6, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant un nouvel envoi." };

  const db = createServiceClient();
  const path = `manuel/${crypto.randomUUID()}.pdf`;
  const { data, error } = await db.storage.from(UPLOAD_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Envoi impossible pour le moment (stockage indisponible)." };
  return { ok: true, data: { path: data.path, token: data.token } };
}

const importSchema = z.object({
  path: z.string().regex(UPLOAD_PATH_RE, "Fichier introuvable."),
  fileName: z.string().max(200).optional(),
});

/** Étape 2 : lecture du fichier envoyé, contrôles, enregistrement ; le fichier est supprimé dans tous les cas. */
export async function importUploadedBocAction(input: { path: string; fileName?: string }): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Fichier introuvable." };
  const limit = rateLimit(`boc-upload-import:${ctx.userId}`, 6, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant un nouvel essai." };

  const { path } = parsed.data;
  // Nom affiché dans le journal uniquement (caractères simples)
  const fileName = (parsed.data.fileName ?? "").replace(/[^\w .()-]/g, "").trim().slice(0, 80) || undefined;
  const db = createServiceClient();
  const storage = db.storage.from(UPLOAD_BUCKET);
  try {
    const { data: blob, error } = await storage.download(path);
    if (error || !blob) return { ok: false, error: "Fichier introuvable : envoyez-le de nouveau." };
    if (blob.size > MAX_PDF_BYTES) return { ok: false, error: "Fichier trop volumineux (20 Mo au maximum)." };
    const result = await importUploadedBoc(db, new Uint8Array(await blob.arrayBuffer()), { fileName });
    await logAdminAction(ctx, "boc_import_manuel", "market_session", result.imported[0] ?? null, { outcome: result.outcome, fichier: fileName });
    if (result.imported.length) {
      await announceSessionRecap(db).catch(() => null);
      await checkPriceAlerts(db).catch(() => null);
    }
    revalidatePath("/admin/sources");
    if (result.outcome === "importe" || result.outcome === "a_jour") return { ok: true, message: result.message };
    return { ok: false, error: result.message };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Import impossible." };
  } finally {
    await storage.remove([path]).catch(() => null);
    await removeOrphanUploads(storage).catch(() => null);
  }
}

async function removeOrphanUploads(storage: ReturnType<ReturnType<typeof createServiceClient>["storage"]["from"]>) {
  const { data } = await storage.list("manuel", { limit: 100 });
  const old = (data ?? []).filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > ORPHAN_MAX_AGE_MS);
  if (old.length) await storage.remove(old.map((f) => `manuel/${f.name}`));
}
