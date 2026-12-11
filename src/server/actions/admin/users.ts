"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { BROADCAST_AUDIENCES, USER_ROLES, broadcastSchema, type BroadcastInput } from "@/lib/validation/admin";
import { generateTemporaryPassword } from "@/lib/auth/temporary-password";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";
import { createServiceClient } from "@/lib/supabase/admin";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();

/** Messages des fonctions SQL d'administration (rédigés en français, sans donnée sensible). */
function rpcError(error: { code?: string; message: string }, fallback: string) {
  return ["42501", "22023", "P0002"].includes(error.code ?? "") ? error.message.replace(/^Accès refusé : /, "") : fallback;
}

// -----------------------------------------------------------------------------
// Comptes (rôle et suspension : vérifiés et journalisés par les fonctions SQL)
// -----------------------------------------------------------------------------

export async function setUserRoleAction(userId: string, role: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(userId).success || !(USER_ROLES as readonly string[]).includes(role)) return { ok: false, error: "Requête invalide." };
  const { error } = await ctx.supabase.rpc("admin_set_user_role", { target_user: userId, new_role: role });
  if (error) return { ok: false, error: rpcError(error, "Modification du rôle impossible.") };
  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: "Rôle mis à jour." };
}

export async function setUserSuspendedAction(userId: string, suspended: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(userId).success || typeof suspended !== "boolean") return { ok: false, error: "Requête invalide." };
  // 1. Autorisation, contrôle de la cible et journal d'audit : en base (fonction security definer).
  const { error } = await ctx.supabase.rpc("admin_set_user_suspended", { target_user: userId, is_suspended: suspended });
  if (error) return { ok: false, error: rpcError(error, "Mise à jour impossible.") };
  revalidatePath("/admin/utilisateurs");

  // 2. Blocage au niveau de Supabase Auth : plus de connexion ni de renouvellement de session
  //    (la session en cours expire avec son jeton d'accès, au plus tard sous une heure).
  const authBlocked = await setAuthBan(userId, suspended);
  if (suspended) {
    return {
      ok: true,
      message: authBlocked
        ? "Compte suspendu : accès à l'espace membre et connexion bloqués."
        : "Compte suspendu dans l'application. Blocage de la connexion non appliqué (clé serveur Supabase absente).",
    };
  }
  return { ok: true, message: authBlocked ? "Compte réactivé." : "Compte réactivé dans l'application (vérifiez la connexion : clé serveur Supabase absente)." };
}

/**
 * Mot de passe temporaire pour un membre qui a oublié le sien (aucun e-mail n'est envoyé
 * pendant la phase de test). Jamais pour soi-même ni pour un autre administrateur.
 * Le mot de passe est renvoyé une seule fois à l'administrateur et n'est ni stocké ni journalisé.
 */
export async function setTemporaryPasswordAction(userId: string): Promise<ActionResult<{ password: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(userId).success) return { ok: false, error: "Requête invalide." };
  if (userId === ctx.userId) return { ok: false, error: "Changez votre propre mot de passe depuis Profil → Sécurité." };
  const limit = rateLimit(`temp-password:${ctx.userId}`, 10, 60 * 60_000);
  if (!limit.ok) return { ok: false, error: "Trop de mots de passe temporaires en peu de temps. Réessayez plus tard." };

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ok: false, error: "Clé serveur Supabase absente : opération impossible." };
  }
  const { data: target, error: readError } = await service.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (readError) return { ok: false, error: "Lecture du compte impossible." };
  if (!target) return { ok: false, error: "Compte introuvable." };
  if (target.role === "administrateur") {
    return { ok: false, error: "Impossible pour un compte administrateur : il doit changer son mot de passe lui-même." };
  }

  const password = generateTemporaryPassword();
  const { error } = await service.auth.admin.updateUserById(userId, { password });
  if (error) {
    console.error("[admin] mot de passe temporaire impossible", error.code ?? error.status);
    return { ok: false, error: "Modification du mot de passe impossible pour le moment." };
  }
  // Journal : qui, pour quel compte, quand. Jamais le mot de passe.
  await logAdminAction(ctx, "mot_de_passe_temporaire", "profile", userId);
  return { ok: true, message: "Mot de passe temporaire créé.", data: { password } };
}

// -----------------------------------------------------------------------------
// Notifications
// -----------------------------------------------------------------------------

export async function broadcastNotificationAction(input: BroadcastInput): Promise<ActionResult<{ count: number }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = broadcastSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const limit = rateLimit(`broadcast:${ctx.userId}`, 5, 60 * 60_000);
  if (!limit.ok) return { ok: false, error: "Trop de diffusions en peu de temps. Réessayez plus tard." };
  const v = parsed.data;
  const preference = BROADCAST_AUDIENCES.find((a) => a.code === v.audience)?.preference ?? null;
  const { data, error } = await ctx.supabase.rpc("admin_broadcast_notification", {
    p_kind: v.kind,
    p_title: v.title,
    p_body: v.body,
    // Paramètre SQL nullable (lien facultatif) que le générateur de types déclare en `string`
    p_link: (v.link || null) as string,
    p_preference: preference ?? undefined,
  });
  if (error) return { ok: false, error: rpcError(error, "Diffusion impossible.") };
  revalidatePath("/admin/notifications");
  const count = data ?? 0;
  return { ok: true, message: `Notification envoyée à ${count} compte${count > 1 ? "s" : ""}.`, data: { count } };
}

export async function notifyDividendHoldersAction(dividendId: string): Promise<ActionResult<{ count: number }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(dividendId).success) return { ok: false, error: "Dividende invalide." };
  const { data, error } = await ctx.supabase.rpc("admin_notify_dividend_holders", { p_dividend_id: dividendId });
  if (error) return { ok: false, error: rpcError(error, "Envoi de l'alerte impossible.") };
  revalidatePath("/admin/notifications");
  const count = data ?? 0;
  return {
    ok: true,
    message: count ? `Alerte envoyée à ${count} détenteur${count > 1 ? "s" : ""}.` : "Aucun détenteur à notifier (ou alertes désactivées).",
    data: { count },
  };
}

/** Bannit ou rétablit le compte dans Supabase Auth. Appelé uniquement après la validation en base ci-dessus. */
async function setAuthBan(userId: string, banned: boolean): Promise<boolean> {
  try {
    const service = createServiceClient();
    const { error } = await service.auth.admin.updateUserById(userId, { ban_duration: banned ? "876000h" : "none" });
    if (error) console.error("[admin] blocage Auth impossible", error.code ?? error.status);
    return !error;
  } catch {
    return false;
  }
}
