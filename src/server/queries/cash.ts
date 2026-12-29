import type { CashKind } from "@/lib/finance/cash";
import { createClient } from "@/lib/supabase/server";

export interface CashMovementRow {
  id: string;
  portfolioId: string;
  kind: CashKind;
  date: string;
  amount: number;
  notes: string | null;
}

/** Mouvements d'espèces de l'utilisateur connecté (RLS : uniquement les siens). */
export async function getCashMovements(): Promise<CashMovementRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cash_movements")
    .select("id, portfolio_id, kind, movement_date, amount, notes")
    .order("movement_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) return [];
  return (data ?? []).map((m) => ({
    id: m.id,
    portfolioId: m.portfolio_id,
    kind: m.kind as CashKind,
    date: m.movement_date,
    amount: Number(m.amount),
    notes: m.notes,
  }));
}
