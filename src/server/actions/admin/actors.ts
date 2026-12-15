"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { actorCorrectionSchema, type ActorCorrectionInput } from "@/lib/validation/actor-admin";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { checkActorWebsites } from "@/server/jobs/actor-links";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };

function revalidateActors() {
  revalidatePath("/actualites/agrees");
  revalidatePath("/admin/acteurs");
  revalidatePath("/admin");
}

/**
 * Corrige les coordonnées d'un acteur (site, e-mail, téléphone, adresse). Seules ces colonnes
 * sont modifiables, et seulement par un administrateur (droit par colonne et RLS en base).
 */
export async function updateActorCorrectionAction(actorId: string, input: ActorCorrectionInput): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!z.uuid().safeParse(actorId).success) return { ok: false, error: "Acteur inconnu." };
  const parsed = actorCorrectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs signalés.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("market_actors")
    .update({
      website_verified: v.website,
      website_hidden: v.websiteHidden,
      email_override: v.email,
      phone_override: v.phone,
      head_office_override: v.headOffice,
    })
    .eq("id", actorId)
    .select("name")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, "acteur_corrige", "market_actor", actorId, {
    nom: data.name,
    site: v.website,
    site_officiel_masque: v.websiteHidden,
    email: v.email,
    telephone: v.phone,
    adresse: v.headOffice,
  });
  revalidateActors();
  return { ok: true, message: `Fiche de ${data.name} mise à jour.` };
}

/** Contrôle immédiat de tous les liens (mêmes règles que le passage hebdomadaire). */
export async function runActorLinksCheckAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const limit = rateLimit(`actor-links:${ctx.userId}`, 3, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: "Patientez quelques minutes avant un nouveau contrôle." };
  try {
    const r = await checkActorWebsites(createServiceClient(), { force: true, deadlineMs: 45_000 });
    await logAdminAction(ctx, "liens_acteurs_controles", "market_actor", null, { ...r });
    revalidateActors();
    const parts = [`${r.checked} site(s) contrôlé(s)`, `${r.ok} en ligne`, `${r.failing} en panne`];
    if (r.remaining) parts.push(`${r.remaining} restant(s) : relancez le contrôle`);
    return { ok: true, message: parts.join(" · ") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Contrôle impossible." };
  }
}
