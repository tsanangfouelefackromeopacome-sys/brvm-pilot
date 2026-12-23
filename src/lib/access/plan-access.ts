import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** Niveau d'accès du membre connecté pour l'Assistant PILOT IA et les Vidéos BRVM. */
export interface PlanAccess {
  /** L'offre Essentiel est en vente (active, avec un lien d'achat) */
  essentielOpen: boolean;
  /** Le membre peut utiliser l'Assistant PILOT IA et les Vidéos BRVM */
  allowed: boolean;
  /** Niveau retenu pour le quota de questions à l'assistant */
  tier: "gratuit" | "essentiel" | "premium";
  /** Offre Essentiel à proposer quand l'accès est fermé */
  essentielPlan: { name: string; priceFcfa: number; purchaseUrl: string } | null;
}

/**
 * L'Assistant PILOT IA et les Vidéos BRVM sont inclus dans Essentiel, Premium et
 * l'Accompagnement. Tant que l'offre Essentiel n'est pas ouverte à la vente,
 * ils restent accessibles à tous les membres, comme avant : personne ne perd un
 * service qu'il ne pourrait pas encore acheter.
 */
export async function getPlanAccess(supabase: SupabaseClient<Database>): Promise<PlanAccess> {
  const [{ data: plan }, { data: premium }, { data: essentiel }] = await Promise.all([
    supabase.from("subscription_plans").select("name, price_fcfa, purchase_url, is_active").eq("code", "essentiel").maybeSingle(),
    supabase.rpc("has_premium_access"),
    // Absente tant que la migration de l'offre n'est pas appliquée : traitée comme « non »
    supabase.rpc("has_essentiel_access"),
  ]);
  const essentielOpen = Boolean(plan?.is_active && plan.purchase_url && plan.price_fcfa > 0);
  const tier = premium ? "premium" : essentiel ? "essentiel" : "gratuit";
  return {
    essentielOpen,
    allowed: tier !== "gratuit" || !essentielOpen,
    tier,
    essentielPlan: essentielOpen && plan?.purchase_url ? { name: plan.name, priceFcfa: plan.price_fcfa, purchaseUrl: plan.purchase_url } : null,
  };
}
