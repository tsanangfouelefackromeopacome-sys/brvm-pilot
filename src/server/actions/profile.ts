"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/admin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import {
  deleteAccountSchema,
  onboardingSchema,
  preferencesSchema,
  profileSchema,
} from "@/lib/validation/profile";
import { zodFieldErrors, type ActionResult } from "./types";

async function authedClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const NOT_AUTHENTICATED: ActionResult = { ok: false, error: "Votre session a expiré. Reconnectez-vous." };

export async function completeOnboardingAction(input: unknown): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const v = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: v.fullName,
      country: v.country,
      investor_level: v.investorLevel,
      notification_preferences: v.notifications,
      onboarding_completed: true,
    })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Impossible d'enregistrer vos préférences. Réessayez." };
  revalidatePath("/", "layout");
  redirect("/tableau-de-bord");
}

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const v = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: v.fullName, country: v.country, investor_level: v.investorLevel })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Impossible d'enregistrer le profil." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil mis à jour." };
}

export async function updatePreferencesAction(input: unknown): Promise<ActionResult> {
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Préférences invalides." };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const v = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({ notification_preferences: v.notifications, ai_portfolio_access: v.aiPortfolioAccess, theme: v.theme })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Impossible d'enregistrer les préférences." };
  revalidatePath("/profil");
  return { ok: true, message: "Préférences enregistrées." };
}

export async function changePasswordAction(input: { password: string; confirmPassword: string }): Promise<ActionResult> {
  const { resetPasswordSchema } = await import("@/lib/validation/auth");
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { ok: false, error: "Le nouveau mot de passe doit être différent de l'ancien." };
    if (error.code === "reauthentication_needed") return { ok: false, error: "Pour des raisons de sécurité, reconnectez-vous puis réessayez." };
    return { ok: false, error: "Impossible de modifier le mot de passe." };
  }
  return { ok: true, message: "Mot de passe modifié." };
}

/**
 * Suppression définitive du compte. Nécessite la clé secrète Supabase côté serveur
 * (suppression dans auth.users, qui supprime en cascade profil, portefeuilles,
 * transactions, favoris, progression et conversations).
 */
export async function deleteAccountAction(input: unknown): Promise<ActionResult> {
  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Confirmation invalide." };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const rl = rateLimit(await clientKey(`suppression:${user.id}`), 3, 60 * 60 * 1000);
  if (!rl.ok) return { ok: false, error: "Trop de tentatives. Réessayez plus tard." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role === "administrateur") {
    return { ok: false, error: "Un compte administrateur ne peut pas être supprimé depuis cet écran. Retirez d'abord le rôle administrateur." };
  }

  let admin;
  try {
    admin = createServiceClient();
  } catch {
    return { ok: false, error: "La suppression automatique n'est pas configurée sur ce serveur. Contactez le support." };
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, error: "La suppression a échoué. Réessayez ou contactez le support." };
  await supabase.auth.signOut();
  redirect("/?compte-supprime=1");
}

/** Active ou désactive une seule préférence de notification (ex. citation du jour). */
export async function setNotificationPreferenceAction(key: string, value: boolean): Promise<ActionResult> {
  const { NOTIFICATION_KEYS, parseNotificationPreferences } = await import("@/lib/validation/profile");
  if (!NOTIFICATION_KEYS.some((n) => n.key === key) || typeof value !== "boolean") return { ok: false, error: "Préférence invalide." };
  const { supabase, user } = await authedClient();
  if (!user) return NOT_AUTHENTICATED;
  const { data: profile } = await supabase.from("profiles").select("notification_preferences").eq("id", user.id).single();
  const prefs = { ...parseNotificationPreferences(profile?.notification_preferences), [key]: value };
  const { error } = await supabase.from("profiles").update({ notification_preferences: prefs }).eq("id", user.id);
  if (error) return { ok: false, error: "Impossible d'enregistrer la préférence." };
  revalidatePath("/", "layout");
  return { ok: true, message: value ? "Notification activée." : "Notification désactivée." };
}
