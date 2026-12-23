"use server";

import { revalidatePath } from "next/cache";
import { matchBroker, normalizeBroker } from "@/lib/brokers/match";
import { deducedRatePct, type FeeSchedule } from "@/lib/finance/fees";
import { BROKER_TARIFF_COLUMNS, officialTariffFromRow, type OfficialTariff } from "@/lib/finance/sgi-grid";
import { TARIFF_SHEET_INSTRUCTIONS, interpretTariffSheet, tariffSheetSchema, type TariffReading } from "@/lib/import/tariff";
import { tariffProposalSchema } from "@/lib/market/brvm-pages/tariff-decisions";
import { createClient } from "@/lib/supabase/server";
import { brokerTariffSchema, myTariffSchema } from "@/lib/validation/fees";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { ImportError, importsLeftToday, readUploadedDocument } from "@/server/import/read-document";
import { applyTariffProposal } from "@/server/jobs/tariff-decisions";
import { documentReaderAvailable } from "@/lib/ai/documents";
import { zodFieldErrors, type ActionResult } from "./types";

export interface BrokerOption {
  id: string;
  name: string;
}

export interface FeeContext {
  brokers: BrokerOption[];
  /** Grilles officielles des SGI (par identifiant de SGI) */
  official: Record<string, OfficialTariff & { effectiveDate: string | null; note: string | null }>;
  mine: { id: string; brokerName: string; marketActorId: string | null; schedule: FeeSchedule; source: "saisie" | "fiche_importee"; isDefault: boolean }[];
  /** Taux déduits des opérations déjà saisies, par SGI (nom normalisé) */
  deduced: { key: string; brokerName: string; buyPct: number | null; sellPct: number | null; count: number }[];
  /** SGI proposée pour une nouvelle opération (tarif par défaut, sinon dernière SGI utilisée) */
  suggestedBroker: string | null;
  aiAvailable: boolean;
  importsLeft: number;
}

const num = (v: number | string | null) => (v === null ? null : Number(v));
const SGI_TYPE = "Sociétés de Gestion et d'Intermédiation (SGI)";

/** Liste des SGI agréées, grilles officielles, tarifs de l'utilisateur et taux déduits de ses opérations. */
export async function getFeeContextAction(): Promise<ActionResult<FeeContext>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const [{ data: actors }, { data: official }, { data: mine }, { data: tx }, importsLeft] = await Promise.all([
    supabase.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", SGI_TYPE).order("name"),
    supabase.from("broker_tariffs").select(BROKER_TARIFF_COLUMNS),
    supabase.from("user_broker_fees").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
    supabase.from("transactions").select("broker, side, quantity, unit_price, fees, trade_date, created_at").eq("user_id", user.id).not("broker", "is", null).order("created_at", { ascending: false }).limit(500),
    importsLeftToday(supabase, user.id, "tarif"),
  ]);
  const brokers = actors ?? [];

  const groups = new Map<string, { brokerName: string; trades: { side: "achat" | "vente"; quantity: number; unitPrice: number; fees: number; date: string }[] }>();
  for (const t of tx ?? []) {
    if (!t.broker?.trim()) continue;
    const key = matchBroker(t.broker, brokers)?.id ?? normalizeBroker(t.broker);
    const g = groups.get(key) ?? { brokerName: t.broker.trim(), trades: [] };
    g.trades.push({ side: t.side as "achat" | "vente", quantity: Number(t.quantity), unitPrice: Number(t.unit_price), fees: Number(t.fees), date: t.trade_date });
    groups.set(key, g);
  }
  const deduced = [...groups.entries()]
    .map(([key, g]) => ({ key, brokerName: g.brokerName, buyPct: deducedRatePct(g.trades, "achat"), sellPct: deducedRatePct(g.trades, "vente"), count: g.trades.filter((t) => t.fees > 0).length }))
    .filter((d) => d.buyPct !== null || d.sellPct !== null);

  const mineRows = (mine ?? []).map((m) => ({
    id: m.id,
    brokerName: m.broker_name,
    marketActorId: m.market_actor_id,
    schedule: { mode: m.mode as FeeSchedule["mode"], buyPct: Number(m.buy_rate_pct), sellPct: Number(m.sell_rate_pct), minCommission: num(m.min_commission), taxPct: Number(m.tax_pct), marketFeesIncluded: m.market_fees_included },
    source: m.source as "saisie" | "fiche_importee",
    isDefault: m.is_default,
  }));

  return {
    ok: true,
    data: {
      brokers,
      official: Object.fromEntries((official ?? []).map((o) => [o.market_actor_id, officialTariffFromRow(o)])),
      mine: mineRows,
      deduced,
      suggestedBroker: mineRows.find((m) => m.isDefault)?.brokerName ?? (tx ?? []).find((t) => t.broker?.trim())?.broker?.trim() ?? null,
      aiAvailable: documentReaderAvailable(),
      importsLeft,
    },
  };
}

/** Lecture par l'IA d'une fiche de tarification ou d'un avis d'opéré (le fichier n'est pas conservé). */
export async function analyzeTariffAction(formData: FormData): Promise<ActionResult<TariffReading & { marketActorId: string | null; matchedName: string | null }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const admin = formData.get("pour") === "grille_sgi" ? await getAdminContext() : null;
  if (formData.get("pour") === "grille_sgi" && !admin) return { ok: false, error: "Accès réservé aux administrateurs." };
  try {
    const { data } = await readUploadedDocument({
      supabase,
      userId: user.id,
      kind: admin ? "grille_sgi" : "tarif",
      file: formData.get("fichier"),
      instructions: TARIFF_SHEET_INSTRUCTIONS,
      schema: tariffSheetSchema,
      countLines: () => 1,
    });
    const reading = interpretTariffSheet(data);
    const { data: actors } = await supabase.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", SGI_TYPE);
    const matched = matchBroker(reading.brokerName, actors ?? []);
    return { ok: true, data: { ...reading, marketActorId: matched?.id ?? null, matchedName: matched?.name ?? null } };
  } catch (e) {
    return { ok: false, error: e instanceof ImportError ? e.message : "Lecture impossible." };
  }
}

/** Enregistre (ou met à jour) le tarif de l'utilisateur pour une SGI. */
export async function saveMyTariffAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = myTariffSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du tarif.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const v = parsed.data;
  const { data: actors } = await supabase.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", SGI_TYPE);
  const actor = matchBroker(v.brokerName, actors ?? []);
  const brokerName = actor?.name ?? v.brokerName;
  const { data: existing } = await supabase.from("user_broker_fees").select("id, broker_name, market_actor_id").eq("user_id", user.id);
  const same = (existing ?? []).find((e) => (actor && e.market_actor_id === actor.id) || normalizeBroker(e.broker_name) === normalizeBroker(brokerName));
  if (v.isDefault) await supabase.from("user_broker_fees").update({ is_default: false }).eq("user_id", user.id).eq("is_default", true);
  const row = {
    broker_name: brokerName,
    market_actor_id: actor?.id ?? null,
    mode: v.mode,
    buy_rate_pct: v.buyPct,
    sell_rate_pct: v.sellPct,
    min_commission: v.mode === "detail" ? v.minCommission : null,
    tax_pct: v.mode === "detail" ? v.taxPct : 0,
    market_fees_included: v.mode === "detail" ? v.marketFeesIncluded : false,
    source: v.source,
    is_default: v.isDefault || !(existing ?? []).some((e) => e.id !== same?.id),
  };
  const res = same
    ? await supabase.from("user_broker_fees").update(row).eq("id", same.id).select("id").single()
    : await supabase.from("user_broker_fees").insert({ ...row, user_id: user.id }).select("id").single();
  if (res.error || !res.data) return { ok: false, error: "Enregistrement impossible. Réessayez." };
  revalidatePath("/portefeuille");
  return { ok: true, message: `Tarif enregistré pour ${brokerName}.`, data: { id: res.data.id } };
}

export async function deleteMyTariffAction(id: string): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Tarif introuvable." };
  const supabase = await createClient();
  const { error } = await supabase.from("user_broker_fees").delete().eq("id", id);
  if (error) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/portefeuille");
  return { ok: true, message: "Tarif supprimé." };
}

/** Administration : grille officielle d'une SGI (source obligatoire). */
export async function saveBrokerTariffAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  const parsed = brokerTariffSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs de la grille.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { error } = await ctx.supabase.from("broker_tariffs").upsert({
    market_actor_id: v.marketActorId,
    buy_commission_pct: v.buyPct,
    sell_commission_pct: v.sellPct,
    min_commission: v.minCommission,
    tax_pct: v.taxPct,
    market_fees_included: v.marketFeesIncluded,
    source_label: v.sourceLabel,
    source_url: v.sourceUrl,
    effective_date: v.effectiveDate,
    note: v.note,
    commission_is_max: v.commissionIsMax,
    prices_excl_tax: v.pricesExclTax,
    // Le détail ligne par ligne (grid_lines) et l'origine de la grille ne sont pas envoyés : ils sont conservés.
    updated_at: new Date().toISOString(),
    updated_by: ctx.userId,
  });
  if (error) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, "grille_sgi_modifiee", "market_actor", v.marketActorId, { buy: v.buyPct, sell: v.sellPct, source: v.sourceLabel });
  revalidatePath("/admin/acteurs");
  return { ok: true, message: "Grille de la SGI enregistrée." };
}

export async function deleteBrokerTariffAction(marketActorId: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  if (!/^[0-9a-f-]{36}$/i.test(marketActorId)) return { ok: false, error: "SGI introuvable." };
  const { error } = await ctx.supabase.from("broker_tariffs").delete().eq("market_actor_id", marketActorId);
  if (error) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "grille_sgi_supprimee", "market_actor", marketActorId);
  revalidatePath("/admin/acteurs");
  return { ok: true, message: "Grille supprimée." };
}

/** Administration : applique la grille lue par l'IA dans une décision d'homologation publiée par la BRVM. */
export async function applyTariffDecisionAction(url: string, marketActorId?: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  if (typeof url !== "string" || !url.startsWith("https://www.brvm.org/") || url.length > 500) return { ok: false, error: "Décision introuvable." };
  const { data: d } = await ctx.supabase.from("tariff_decisions").select("url, title, published_on, market_actor_id, proposal").eq("url", url).maybeSingle();
  if (!d) return { ok: false, error: "Décision introuvable." };
  const actorId = marketActorId && /^[0-9a-f-]{36}$/i.test(marketActorId) ? marketActorId : d.market_actor_id;
  if (!actorId) return { ok: false, error: "Choisissez la SGI concernée." };
  const parsed = tariffProposalSchema.safeParse(d.proposal);
  if (!parsed.success) return { ok: false, error: "Aucune grille lisible pour cette décision : saisissez-la à la main." };
  try {
    await applyTariffProposal(ctx.supabase, actorId, d.url, parsed.data, ctx.userId, d.published_on);
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message.startsWith("Taux") ? e.message : "Enregistrement impossible." };
  }
  await ctx.supabase.from("tariff_decisions").update({ status: "integree", market_actor_id: actorId, note: "Grille vérifiée et appliquée par l'administrateur." }).eq("url", d.url);
  await logAdminAction(ctx, "grille_sgi_decision_appliquee", "market_actor", actorId, { decision: d.title.slice(0, 120) });
  revalidatePath("/admin/acteurs");
  revalidatePath("/outils/frais-sgi", "layout");
  return { ok: true, message: "Grille appliquée : elle s'affiche déjà pour les clients de cette SGI." };
}

export async function ignoreTariffDecisionAction(url: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, error: "Accès réservé aux administrateurs." };
  if (typeof url !== "string" || !url.startsWith("https://www.brvm.org/") || url.length > 500) return { ok: false, error: "Décision introuvable." };
  const { error } = await ctx.supabase.from("tariff_decisions").update({ status: "ignoree", note: "Ignorée par l'administrateur." }).eq("url", url);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, "grille_sgi_decision_ignoree", "tariff_decision", null, { url: url.slice(0, 200) });
  revalidatePath("/admin/acteurs");
  return { ok: true, message: "Décision ignorée." };
}
