import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { aiDailyLimit } from "./provider";

/** Début de la journée en cours (UTC, fuseau d'Abidjan/Dakar). */
export function startOfTodayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/** Quota journalier de questions à l'assistant (compté en base, RLS : messages de l'utilisateur). */
export async function getAiUsage(supabase: SupabaseClient<Database>) {
  const [{ count }, { data: premium }] = await Promise.all([
    supabase.from("ai_messages").select("id", { count: "exact", head: true }).eq("role", "user").gte("created_at", startOfTodayUTC()),
    supabase.rpc("has_premium_access"),
  ]);
  const limit = aiDailyLimit(Boolean(premium));
  const used = count ?? 0;
  return { used, limit, remaining: Math.max(0, limit - used), premium: Boolean(premium) };
}
