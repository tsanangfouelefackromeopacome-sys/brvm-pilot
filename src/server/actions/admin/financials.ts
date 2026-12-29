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
