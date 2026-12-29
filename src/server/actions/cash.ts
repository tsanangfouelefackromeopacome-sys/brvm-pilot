"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { cashMovementSchema } from "@/lib/validation/cash";
import { zodFieldErrors, type ActionResult } from "./types";

/** Enregistre un mouvement d'espèces dans un portefeuille de l'utilisateur (RLS en plus). */
export async function createCashMovementAction(
  input: unknown,
): Promise<ActionResult> {
  const parsed = cashMovementSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: "Vérifiez les champs du formulaire.",
      fieldErrors: zodFieldErrors(parsed.error.issues),
    };
  const v = parsed.data;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée : reconnectez-vous." };
  const { data: portfolio } = await supabase
    .from("portfolios")
    .select("id")
    .eq("id", v.portfolioId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!portfolio) return { ok: false, error: "Portefeuille introuvable." };

  const { error } = await supabase
    .from("cash_movements")
    .insert({
      portfolio_id: v.portfolioId,
      kind: v.kind,
      movement_date: v.date,
      amount: v.amount,
      notes: v.notes,
    });
  if (error) {
    if (error.code === "23505")
      return {
        ok: false,
        error:
          "Ce portefeuille a déjà un solde de départ : supprimez-le avant d'en saisir un autre.",
        fieldErrors: { kind: ["Un seul solde de départ par portefeuille."] },
      };
    if (error.code === "P0001") return { ok: false, error: error.message };
    return { ok: false, error: "Enregistrement impossible. Réessayez." };
  }
  revalidatePath("/portefeuille");
  return {
    ok: true,
    message:
      v.kind === "solde_depart"
        ? "Solde de départ enregistré."
        : "Mouvement enregistré.",
  };
}

export async function deleteCashMovementAction(
  id: string,
): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, error: "Identifiant invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée : reconnectez-vous." };
  const { error, count } = await supabase
    .from("cash_movements")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/portefeuille");
  return { ok: true, message: "Mouvement supprimé." };
}
