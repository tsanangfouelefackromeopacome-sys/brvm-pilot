import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { getPlanAccess, type PlanAccess } from "@/lib/access/plan-access";
import { aiDailyLimit } from "./provider";

/** Début de la journée en cours (UTC, fuseau d'Abidjan/Dakar). */
export function startOfTodayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/**
 * Quota journalier de questions à l'assistant (compté en base, RLS : messages de l'utilisateur).
 * `locked` : l'assistant est réservé aux offres Essentiel, Premium et Accompagnement.
 */
export async function getAiUsage(supabase: SupabaseClient<Database>, access?: PlanAccess) {
  const [{ count }, resolved] = await Promise.all([
    supabase.from("ai_messages").select("id", { count: "exact", head: true }).eq("role", "user").gte("created_at", startOfTodayUTC()),
    access ? Promise.resolve(access) : getPlanAccess(supabase),
  ]);
  const limit = resolved.allowed ? aiDailyLimit(resolved.tier) : 0;
  const used = count ?? 0;
  return { used, limit, remaining: Math.max(0, limit - used), premium: resolved.tier === "premium", locked: !resolved.allowed, access: resolved };
}
