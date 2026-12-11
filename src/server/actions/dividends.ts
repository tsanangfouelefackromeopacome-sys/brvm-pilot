"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dividendPaymentSchema } from "@/lib/validation/dividend";
import { zodFieldErrors, type ActionResult } from "./types";

async function userClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Enregistre un dividende réellement perçu (saisie manuelle à partir du relevé de la SGI). */
export async function createDividendPaymentAction(input: unknown): Promise<ActionResult> {
  const parsed = dividendPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await userClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const v = parsed.data;

  if (v.dividendId) {
    const { data: div } = await supabase.from("dividends").select("security_id").eq("id", v.dividendId).maybeSingle();
    if (!div || div.security_id !== v.securityId) return { ok: false, error: "Le dividende sélectionné ne correspond pas à cette société." };
    const { data: dup } = await supabase.from("dividend_payments").select("id").eq("dividend_id", v.dividendId).eq("user_id", user.id).limit(1);
    if (dup?.length) return { ok: false, error: "Vous avez déjà enregistré ce dividende." };
  }
  if (v.portfolioId) {
    const { data: pf } = await supabase.from("portfolios").select("id").eq("id", v.portfolioId).maybeSingle();
    if (!pf) return { ok: false, error: "Portefeuille introuvable." };
  }

  const { error } = await supabase.from("dividend_payments").insert({
    security_id: v.securityId,
    dividend_id: v.dividendId,
    portfolio_id: v.portfolioId,
    payment_date: v.paymentDate,
    shares_held: v.sharesHeld,
    gross_amount: v.grossAmount,
    withholding_tax: v.withholdingTax,
    net_amount: v.netAmount,
    notes: v.notes,
  });
  if (error) return { ok: false, error: "L'enregistrement a échoué." };
  revalidatePath("/dividendes");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/portefeuille");
  return { ok: true, message: "Dividende enregistré." };
}

export async function deleteDividendPaymentAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Identifiant invalide." };
  const { supabase, user } = await userClient();
  if (!user) return { ok: false, error: "Session expirée." };
  const { error, count } = await supabase.from("dividend_payments").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/dividendes");
  revalidatePath("/tableau-de-bord");
  return { ok: true, message: "Dividende supprimé." };
}
