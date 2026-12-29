"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TRAINING_LIMITS } from "@/lib/finance/training";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

const portfolioSchema = z.object({
  name: z.string().trim().min(1, "Donnez un nom au portefeuille.").max(60, "60 caractères au plus."),
  startingCash: z.coerce
    .number({ message: "Indiquez un montant." })
    .int("Indiquez un montant entier en FCFA.")
    .min(TRAINING_LIMITS.minCash, "50 000 FCFA au minimum.")
    .max(TRAINING_LIMITS.maxCash, "50 000 000 FCFA au maximum."),
  brokerActorId: z.uuid({ message: "Choisissez une SGI." }),
});

const orderSchema = z.object({
  portfolioId: z.uuid({ message: "Portefeuille invalide." }),
  securityId: z.uuid({ message: "Choisissez une société." }),
  side: z.enum(["achat", "vente"], { message: "Choisissez acheter ou vendre." }),
  quantity: z.coerce.number({ message: "Indiquez une quantité." }).int("Quantité entière.").min(1, "Au moins 1 action.").max(TRAINING_LIMITS.maxQuantity, "Quantité trop élevée."),
});

async function userClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Ouvre un portefeuille d'entraînement (argent fictif) pour le membre connecté. */
export async function createTrainingPortfolioAction(input: { name: string; startingCash: string | number; brokerActorId: string }): Promise<ActionResult<{ id: string }>> {
  const parsed = portfolioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  const { supabase, user } = await userClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { data, error } = await supabase
    .from("training_portfolios")
    .insert({ name: parsed.data.name, starting_cash: parsed.data.startingCash, broker_actor_id: parsed.data.brokerActorId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Un portefeuille d'entraînement porte déjà ce nom." };
    if (error.code === "P0001") return { ok: false, error: error.message };
    return { ok: false, error: "Impossible d'ouvrir le portefeuille d'entraînement." };
  }
  revalidatePath("/portefeuille");
  return { ok: true, data: { id: data.id }, message: "Portefeuille d'entraînement ouvert." };
}

/** Passe un ordre fictif : la base fixe le cours officiel et les frais, et contrôle liquidités et positions. */
export async function placeTrainingOrderAction(input: { portfolioId: string; securityId: string; side: string; quantity: string | number }): Promise<ActionResult<{ price: number; fees: number; sessionDate: string }>> {
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Ordre invalide." };
  const { supabase, user } = await userClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  if (!rateLimit(`training-order:${user.id}`, 120, 60 * 60_000).ok) return { ok: false, error: "Trop d'ordres en peu de temps : réessayez dans un moment." };
  const v = parsed.data;
  const { data, error } = await supabase.rpc("place_training_order", { p_portfolio: v.portfolioId, p_security: v.securityId, p_side: v.side, p_quantity: v.quantity });
  if (error || !data) return { ok: false, error: error?.code === "P0001" ? error.message : "L'ordre n'a pas pu être exécuté. Réessayez." };
  revalidatePath("/portefeuille");
  return {
    ok: true,
    data: { price: Number(data.unit_price), fees: Number(data.fees), sessionDate: data.session_date },
    message: v.side === "achat" ? "Achat fictif exécuté." : "Vente fictive exécutée.",
  };
}

/** Supprime un portefeuille d'entraînement et ses ordres (RLS : propriétaire uniquement). */
export async function deleteTrainingPortfolioAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Portefeuille invalide." };
  const { supabase, user } = await userClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { data, error } = await supabase.from("training_portfolios").delete().eq("id", id).eq("user_id", user.id).select("id");
  if (error || !data?.length) return { ok: false, error: "Impossible de supprimer ce portefeuille." };
  revalidatePath("/portefeuille");
  return { ok: true, message: "Portefeuille d'entraînement supprimé." };
}
