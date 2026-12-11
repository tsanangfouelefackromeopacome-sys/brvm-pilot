import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type AppRole = "gratuit" | "premium" | "administrateur";

/**
 * Utilisateur courant, vérifié auprès du serveur d'authentification (getUser),
 * et son profil. Mis en cache pour la durée de la requête.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile) return null;
  return { user, profile };
});

/** Exige une session valide et un compte non suspendu. */
export async function requireUser() {
  const current = await getCurrentUser();
  if (!current) redirect("/connexion");
  if (current.profile.suspended) redirect("/compte-suspendu");
  return current;
}

/** Exige le rôle administrateur (vérifié aussi en base via is_admin()). */
export async function requireAdmin() {
  const current = await requireUser();
  if (current.profile.role !== "administrateur") notFound();
  return current;
}

export function isPremium(profile: Pick<Profile, "role">) {
  return profile.role === "premium" || profile.role === "administrateur";
}
