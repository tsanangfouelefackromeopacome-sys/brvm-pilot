"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { validateTradeSequence as validateRawSequence, type Trade } from "@/lib/finance/portfolio";
import { adjustTradesForSplits } from "@/lib/finance/splits";
import { createClient } from "@/lib/supabase/server";
import { portfolioNameSchema, transactionSchema, type TransactionValues } from "@/lib/validation/transaction";
import { zodFieldErrors, type ActionResult } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Fractionnements d'actions, par titre (lecture publique). */
async function loadSplits(supabase: Supabase) {
  const { data } = await supabase.from("stock_splits").select("security_id, split_date, new_shares, old_shares");
  const map = new Map<string, { date: string; newShares: number; oldShares: number }[]>();
  for (const s of data ?? []) map.set(s.security_id, [...(map.get(s.security_id) ?? []), { date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }]);
  return map;
}

/**
 * Vérifie l'enchaînement des opérations en actions d'aujourd'hui : 28 Sonatel achetées avant le
 * fractionnement 10 pour 1 permettent de vendre 280 actions après.
 */
async function sequenceChecker(supabase: Supabase) {
  const splits = await loadSplits(supabase);
  return (trades: Trade[]) => validateRawSequence(adjustTradesForSplits(trades, splits));
}

async function getUserClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Transactions existantes d'un portefeuille (RLS : uniquement celles de l'utilisateur). */
async function loadTrades(supabase: Supabase, portfolioId: string): Promise<Trade[] | null> {
  const { data, error } = await supabase
    .from("transactions")
    .select("id, security_id, side, trade_date, quantity, unit_price, fees, created_at")
    .eq("portfolio_id", portfolioId)
    .limit(5000);
  if (error) return null;
  return (data ?? []).map((t) => ({
    id: t.id,
    securityId: t.security_id,
    side: t.side as Trade["side"],
    date: t.trade_date,
    quantity: t.quantity,
    unitPrice: t.unit_price,
    fees: t.fees,
    createdAt: t.created_at,
  }));
}

function toTrade(id: string, v: TransactionValues, createdAt: string): Trade {
  return { id, securityId: v.securityId, side: v.side, date: v.date, quantity: v.quantity, unitPrice: v.unitPrice, fees: v.fees, createdAt };
}

async function checkOwnership(supabase: Supabase, userId: string, portfolioId: string, securityId: string): Promise<string | null> {
  const [{ data: portfolio }, { data: security }] = await Promise.all([
    supabase.from("portfolios").select("id").eq("id", portfolioId).eq("user_id", userId).maybeSingle(),
    supabase.from("securities").select("id").eq("id", securityId).maybeSingle(),
  ]);
  if (!portfolio) return "Portefeuille introuvable.";
  if (!security) return "Société introuvable.";
  return null;
}

function revalidateAll() {
  revalidatePath("/portefeuille");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/dividendes");
}

export async function createTransactionAction(input: unknown): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const v = parsed.data;

  const ownership = await checkOwnership(supabase, user.id, v.portfolioId, v.securityId);
  if (ownership) return { ok: false, error: ownership };

  const [trades, validateTradeSequence] = await Promise.all([loadTrades(supabase, v.portfolioId), sequenceChecker(supabase)]);
  if (!trades) return { ok: false, error: "Impossible de vérifier vos positions." };
  const sequenceError = validateTradeSequence([...trades, toTrade("nouvelle", v, new Date().toISOString())]);
  if (sequenceError) return { ok: false, error: sequenceError, fieldErrors: { quantity: [sequenceError] } };

  const { error } = await supabase.from("transactions").insert({
    portfolio_id: v.portfolioId,
    security_id: v.securityId,
    side: v.side,
    trade_date: v.date,
    quantity: v.quantity,
    unit_price: v.unitPrice,
    fees: v.fees,
    broker: v.broker,
    notes: v.notes,
  });
  if (error) return { ok: false, error: "L'enregistrement a échoué. Réessayez." };
  revalidateAll();
  return { ok: true, message: v.side === "achat" ? "Achat enregistré." : "Vente enregistrée." };
}

export async function updateTransactionAction(id: string, input: unknown): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Transaction invalide." };
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const v = parsed.data;

  const { data: existing } = await supabase.from("transactions").select("id, portfolio_id, created_at").eq("id", id).maybeSingle();
  if (!existing) return { ok: false, error: "Transaction introuvable." };
  const ownership = await checkOwnership(supabase, user.id, v.portfolioId, v.securityId);
  if (ownership) return { ok: false, error: ownership };

  // Vérifie l'ancien et le nouveau portefeuille (si la transaction change de portefeuille)
  const portfolioIds = new Set([existing.portfolio_id, v.portfolioId]);
  const validateTradeSequence = await sequenceChecker(supabase);
  for (const pid of portfolioIds) {
    const trades = await loadTrades(supabase, pid);
    if (!trades) return { ok: false, error: "Impossible de vérifier vos positions." };
    const next = trades.filter((t) => t.id !== id);
    if (pid === v.portfolioId) next.push(toTrade(id, v, existing.created_at));
    const sequenceError = validateTradeSequence(next);
    if (sequenceError) return { ok: false, error: sequenceError };
  }

  const { error } = await supabase
    .from("transactions")
    .update({
      portfolio_id: v.portfolioId,
      security_id: v.securityId,
      side: v.side,
      trade_date: v.date,
      quantity: v.quantity,
      unit_price: v.unitPrice,
      fees: v.fees,
      broker: v.broker,
      notes: v.notes,
    })
    .eq("id", id);
  if (error) return { ok: false, error: "La modification a échoué. Réessayez." };
  revalidateAll();
  return { ok: true, message: "Transaction modifiée." };
}

export async function deleteTransactionAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Transaction invalide." };
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { data: existing } = await supabase.from("transactions").select("id, portfolio_id").eq("id", id).maybeSingle();
  if (!existing) return { ok: false, error: "Transaction introuvable." };

  const [trades, validateTradeSequence] = await Promise.all([loadTrades(supabase, existing.portfolio_id), sequenceChecker(supabase)]);
  if (!trades) return { ok: false, error: "Impossible de vérifier vos positions." };
  const sequenceError = validateTradeSequence(trades.filter((t) => t.id !== id));
  if (sequenceError) {
    return { ok: false, error: `Suppression impossible : ${sequenceError.charAt(0).toLowerCase()}${sequenceError.slice(1)} Supprimez d'abord la vente correspondante.` };
  }
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return { ok: false, error: "La suppression a échoué." };
  revalidateAll();
  return { ok: true, message: "Transaction supprimée." };
}

export async function createPortfolioAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = portfolioNameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Nom invalide." };
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { count } = await supabase.from("portfolios").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= 10) return { ok: false, error: "Vous pouvez créer 10 portefeuilles au maximum." };
  const { data, error } = await supabase.from("portfolios").insert({ name: parsed.data.name }).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Un portefeuille porte déjà ce nom." };
    return { ok: false, error: "Impossible de créer le portefeuille." };
  }
  revalidatePath("/portefeuille");
  return { ok: true, data: { id: data.id }, message: "Portefeuille créé." };
}
