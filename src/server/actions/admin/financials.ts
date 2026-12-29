"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { financialsSchema, toFcfa } from "@/lib/validation/financials";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = {
  ok: false,
  error: "Accès réservé aux administrateurs.",
};

/**
 * Enregistre (ou remplace) les comptes d'un exercice, saisis depuis les états financiers
 * officiels de la société, avec le lien du document. Administrateur seulement (RLS en base).
 */
export async function saveCompanyFinancialsAction(
  input: unknown,
): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = financialsSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: "Vérifiez les champs signalés.",
      fieldErrors: zodFieldErrors(parsed.error.issues),
    };
  const v = parsed.data;
  const { data: company } = await ctx.supabase
    .from("companies")
    .select("name, slug")
    .eq("id", v.companyId)
    .maybeSingle();
  if (!company) return { ok: false, error: "Société introuvable." };

  const row = {
    company_id: v.companyId,
    fiscal_year: v.fiscalYear,
    revenue: toFcfa(v.revenue, v.unit),
    net_income: toFcfa(v.netIncome, v.unit),
    equity: toFcfa(v.equity, v.unit),
    shares_outstanding: v.sharesOutstanding,
    source_label: v.sourceLabel,
    source_url: v.sourceUrl,
    is_demo: false,
  };
  const { data, error } = await ctx.supabase
    .from("company_financials")
    .upsert(row, { onConflict: "company_id,fiscal_year" })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(
    ctx,
    "comptes_societe_enregistres",
    "company_financials",
    data.id,
    {
      societe: company.name,
      exercice: v.fiscalYear,
      chiffre_affaires: row.revenue,
      resultat_net: row.net_income,
      capitaux_propres: row.equity,
      actions: row.shares_outstanding,
      source: v.sourceUrl,
    },
  );
  revalidatePath("/admin/comptes");
  revalidatePath("/marche/[symbole]", "page");
  return {
    ok: true,
    message: `Exercice ${v.fiscalYear} de ${company.name} enregistré.`,
  };
}

export async function deleteCompanyFinancialsAction(
  id: string,
): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!z.uuid().safeParse(id).success)
    return { ok: false, error: "Identifiant invalide." };
  const { data, error } = await ctx.supabase
    .from("company_financials")
    .delete()
    .eq("id", id)
    .select("fiscal_year, companies(name)")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(
    ctx,
    "comptes_societe_supprimes",
    "company_financials",
    id,
    { societe: data.companies?.name ?? "", exercice: data.fiscal_year },
  );
  revalidatePath("/admin/comptes");
  revalidatePath("/marche/[symbole]", "page");
  return { ok: true, message: `Exercice ${data.fiscal_year} supprimé.` };
}

const SCOPE_LABEL: Record<string, string> = { consolides: "comptes consolidés", sociaux: "comptes sociaux" };

/**
 * Valide une proposition de l'IA : les chiffres, vérifiés par l'administrateur dans le document,
 * deviennent les comptes publiés de l'exercice (lien vers le document officiel).
 */
export async function approveFinancialProposalAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Identifiant invalide." };
  const { data: p } = await ctx.supabase
    .from("company_financial_proposals")
    .select("id, status, company_id, fiscal_year, scope, revenue, net_income, equity, shares_outstanding, company_publications(title, url), companies(name)")
    .eq("id", id)
    .maybeSingle();
  if (!p || p.status !== "a_verifier" || !p.fiscal_year) return { ok: false, error: "Proposition introuvable ou déjà traitée." };
  const pub = p.company_publications;
  if (!pub?.url) return { ok: false, error: "Document source introuvable." };
  const label = `${pub.title}${p.scope ? ` (${SCOPE_LABEL[p.scope]})` : ""}`.slice(0, 200);
  const { error } = await ctx.supabase.from("company_financials").upsert(
    {
      company_id: p.company_id,
      fiscal_year: p.fiscal_year,
      revenue: p.revenue,
      net_income: p.net_income,
      equity: p.equity,
      shares_outstanding: p.shares_outstanding,
      source_label: label,
      source_url: pub.url,
      is_demo: false,
    },
    { onConflict: "company_id,fiscal_year" },
  );
  if (error) return { ok: false, error: "Enregistrement impossible." };
  await ctx.supabase.from("company_financial_proposals").update({ status: "valide", reviewed_by: ctx.userId, reviewed_at: new Date().toISOString() }).eq("id", id);
  await logAdminAction(ctx, "comptes_ia_valides", "company_financials", id, { societe: p.companies?.name ?? "", exercice: p.fiscal_year, source: pub.url });
  revalidatePath("/admin/comptes");
  revalidatePath("/marche/[symbole]", "page");
  return { ok: true, message: `Exercice ${p.fiscal_year} de ${p.companies?.name ?? "la société"} publié.` };
}

export async function rejectFinancialProposalAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Identifiant invalide." };
  const { data, error } = await ctx.supabase
    .from("company_financial_proposals")
    .update({ status: "rejete", reviewed_by: ctx.userId, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "a_verifier")
    .select("fiscal_year, companies(name)")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Proposition introuvable ou déjà traitée." };
  await logAdminAction(ctx, "comptes_ia_rejetes", "company_financial_proposals", id, { societe: data.companies?.name ?? "", exercice: data.fiscal_year });
  revalidatePath("/admin/comptes");
  return { ok: true, message: "Proposition rejetée : saisissez les bons chiffres dans le formulaire si besoin." };
}
