import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type AppRole = "gratuit" | "premium" | "administrateur";

/**
 * Session lue depuis le jeton signé (vérification locale de la signature, sans appel
 * réseau). Suffit pour l'affichage (« Mon espace » ou « Connexion ») ; les accès
 * protégés passent par getCurrentUser / requireUser. Mise en cache pour la requête.
 */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
});

/**
 * Utilisateur courant, vérifié auprès du serveur d'authentification (getUser),
 * et son profil. Mis en cache pour la durée de la requête.
 * Le profil est lu en même temps que la vérification (identifiant du jeton signé),
 * puis n'est retenu que s'il correspond à l'utilisateur confirmé par le serveur.
 */
export const getCurrentUser = cache(async () => {
  const sub = await getSessionUserId();
  if (!sub) return null;
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: profile },
  ] = await Promise.all([supabase.auth.getUser(), supabase.from("profiles").select("*").eq("id", sub).maybeSingle()]);
  if (!user || user.id !== sub || !profile) return null;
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
