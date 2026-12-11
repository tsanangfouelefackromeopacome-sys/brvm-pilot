import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

/**
 * Vérifie côté serveur que l'appelant est administrateur (profil + is_admin() en base).
 * La RLS bloque de toute façon les écritures non autorisées : c'est une double protection.
 */
export async function getAdminContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) return null;
  return { supabase, userId: user.id };
}

type AdminContext = NonNullable<Awaited<ReturnType<typeof getAdminContext>>>;

/** Journal d'audit en ajout seul (admin_logs). Un échec de journalisation n'interrompt pas l'action. */
export async function logAdminAction(
  ctx: AdminContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, Json | undefined> = {},
) {
  const { error } = await ctx.supabase
    .from("admin_logs")
    .insert({ admin_id: ctx.userId, action, entity_type: entityType, entity_id: entityId, details: details as { [key: string]: Json | undefined } });
  if (error) console.error("[admin_logs] journalisation impossible", error.message);
}
