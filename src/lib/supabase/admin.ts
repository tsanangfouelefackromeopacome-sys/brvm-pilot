import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { serverEnv } from "@/lib/env";

/**
 * Client « service role » : CONTOURNE la RLS.
 * Usage strictement limité aux traitements serveur sans utilisateur
 * (tâches planifiées authentifiées par CRON_SECRET, webhooks vérifiés,
 * suppression de compte, blocage Auth d'un compte suspendu après contrôle en base,
 * activation d'un achat confirmé par l'API de la boutique). Ne jamais l'utiliser pour une requête d'utilisateur.
 */
export function createServiceClient() {
  const env = serverEnv();
  if (!env.SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_SECRET_KEY manquante : opération serveur impossible.");
  }
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
