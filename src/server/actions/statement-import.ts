"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { matchBroker } from "@/lib/brokers/match";
import { validateTradeSequence, type Trade } from "@/lib/finance/portfolio";
import { adjustTradesForSplits, type SplitEvent } from "@/lib/finance/splits";
import { STATEMENT_INSTRUCTIONS, buildReviewLines, statementSchema, type ReviewLine } from "@/lib/import/statement";
import { createClient } from "@/lib/supabase/server";
import { transactionSchema } from "@/lib/validation/transaction";
import { ImportError, readUploadedDocument } from "@/server/import/read-document";
import type { ActionResult } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface StatementAnalysis {
  documentType: "releve_portefeuille" | "historique_operations" | "avis_opere" | "autre";
  broker: string | null;
  documentDate: string | null;
  lines: ReviewLine[];
  ignored: string[];
}

const SGI_TYPE = "Sociétés de Gestion et d'Intermédiation (SGI)";

async function portfolioTrades(supabase: Supabase, userId: string, portfolioId: string): Promise<Trade[] | null> {
  const { data: portfolio } = await supabase.from("portfolios").select("id").eq("id", portfolioId).eq("user_id", userId).maybeSingle();
  if (!portfolio) return null;
  const { data } = await supabase.from("transactions").select("id, security_id, side, trade_date, quantity, unit_price, fees, created_at").eq("portfolio_id", portfolioId).limit(5000);
  return (data ?? []).map((t) => ({
    id: t.id,
    securityId: t.security_id,
    side: t.side as Trade["side"],
    date: t.trade_date,
    quantity: t.quantity,
    unitPrice: Number(t.unit_price),
    fees: Number(t.fees),
    createdAt: t.created_at,
  }));
}

/** Lecture du relevé par l'IA, puis lignes proposées à la relecture (rien n'est encore enregistré). */
export async function analyzeStatementAction(formData: FormData): Promise<ActionResult<StatementAnalysis>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const portfolioId = String(formData.get("portefeuille") ?? "");
  if (!z.uuid().safeParse(portfolioId).success) return { ok: false, error: "Choisissez le portefeuille à remplir." };
  const existing = await portfolioTrades(supabase, user.id, portfolioId);
  if (!existing) return { ok: false, error: "Portefeuille introuvable." };

  try {
    const { data } = await readUploadedDocument({
      supabase,
      userId: user.id,
      kind: "releve",
      file: formData.get("fichier"),
      instructions: STATEMENT_INSTRUCTIONS,
      schema: statementSchema,
      countLines: (d) => d.lignes.length,
    });
    if (data.type_document === "autre" && !data.lignes.length) {
      return { ok: false, error: "Ce document ne ressemble pas à un relevé ou à un avis d'opéré de SGI. Envoyez votre relevé de portefeuille ou l'historique de vos opérations." };
    }
    const [{ data: securities }, { data: actors }] = await Promise.all([
      supabase.from("securities").select("id, symbol, companies(name)").eq("is_active", true).eq("security_type", "action"),
      supabase.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", SGI_TYPE),
    ]);
    const refs = (securities ?? []).map((s) => ({ id: s.id, symbol: s.symbol, name: s.companies?.name ?? s.symbol }));
    const today = new Date().toISOString().slice(0, 10);
    const lines = buildReviewLines(data, refs, existing, today);
    const brokerRaw = data.nom_sgi?.trim().slice(0, 80) || null;
    return {
      ok: true,
      data: {
        documentType: data.type_document,
        broker: matchBroker(brokerRaw, actors ?? [])?.name.slice(0, 80) ?? brokerRaw,
        documentDate: data.date_document && /^\d{4}-\d{2}-\d{2}$/.test(data.date_document) ? data.date_document : null,
        lines,
        ignored: data.lignes_ignorees.slice(0, 30).map((x) => x.slice(0, 160)),
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof ImportError ? e.message : "Lecture impossible. Réessayez." };
  }
}

const importSchema = z.object({
  portfolioId: z.uuid(),
  broker: z.string().trim().max(80).regex(/^[^<>]*$/).nullish().transform((v) => v || null),
  documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  lines: z
    .array(
      z.object({
        securityId: z.string(),
        side: z.enum(["achat", "vente"]),
        fromPosition: z.boolean(),
        date: z.string(),
        quantity: z.union([z.number(), z.string()]),
        unitPrice: z.union([z.number(), z.string()]),
        fees: z.union([z.number(), z.string()]),
      }),
    )
    .min(1, "Cochez au moins une ligne à importer.")
    .max(300, "300 lignes au maximum par import."),
});

const frDate = (d: string) => d.split("-").reverse().join("/");

/** Ajoute au portefeuille les lignes relues et validées par l'utilisateur. */
export async function importStatementAction(input: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Lignes invalides." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { portfolioId, broker, documentDate, lines } = parsed.data;

  const existing = await portfolioTrades(supabase, user.id, portfolioId);
  if (!existing) return { ok: false, error: "Portefeuille introuvable." };

  const source = documentDate ? `relevé SGI du ${frDate(documentDate)}` : "relevé SGI";
  const rows = [];
  for (const [i, l] of lines.entries()) {
    const v = transactionSchema.safeParse({
      portfolioId,
      securityId: l.securityId,
      side: l.side,
      date: l.date,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      fees: l.fees,
      broker,
      notes: l.fromPosition ? `Position reprise du ${source} (prix de revient)` : `Importé du ${source}`,
    });
    if (!v.success) return { ok: false, error: `Ligne ${i + 1} : ${v.error.issues[0]?.message ?? "valeur invalide."}` };
    rows.push(v.data);
  }

  const ids = [...new Set(rows.map((r) => r.securityId))];
  const { data: known } = await supabase.from("securities").select("id").in("id", ids);
  if ((known ?? []).length !== ids.length) return { ok: false, error: "Une société choisie est introuvable." };

  const now = Date.now();
  const { data: splitRows } = await supabase.from("stock_splits").select("security_id, split_date, new_shares, old_shares");
  const splits = new Map<string, SplitEvent[]>();
  for (const s of splitRows ?? []) splits.set(s.security_id, [...(splits.get(s.security_id) ?? []), { date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }]);
  // Vérification en actions d'aujourd'hui (fractionnements survenus depuis les achats)
  const sequenceError = validateTradeSequence(
    adjustTradesForSplits(
      [
        ...existing,
        ...rows.map((r, i) => ({ id: `import-${i}`, securityId: r.securityId, side: r.side, date: r.date, quantity: r.quantity, unitPrice: r.unitPrice, fees: r.fees, createdAt: new Date(now + i).toISOString() })),
      ],
      splits,
    ),
  );
  if (sequenceError) return { ok: false, error: `${sequenceError} Vérifiez les dates et les quantités, ou ajoutez d'abord les achats correspondants.` };

  const { error } = await supabase.from("transactions").insert(
    rows.map((r) => ({
      portfolio_id: portfolioId,
      security_id: r.securityId,
      side: r.side,
      trade_date: r.date,
      quantity: r.quantity,
      unit_price: r.unitPrice,
      fees: r.fees,
      broker: r.broker,
      notes: r.notes,
    })),
  );
  if (error) return { ok: false, error: "L'enregistrement a échoué. Aucune ligne n'a été ajoutée. Réessayez." };
  revalidatePath("/portefeuille");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/dividendes");
  return { ok: true, message: `${rows.length} opération(s) ajoutée(s) à votre portefeuille.`, data: { count: rows.length } };
}
