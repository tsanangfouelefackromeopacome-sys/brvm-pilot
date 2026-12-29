import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DocumentReadError, documentReaderAvailable, extractFromDocuments } from "@/lib/ai/documents";
import { checkStatements, STATEMENTS_INSTRUCTIONS, statementsSchema } from "@/lib/finance/statements-extraction";
import { reportFiscalYear } from "@/lib/news/official/brvm-reports";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import { brvmClient } from "./dividends-sync";

type Service = SupabaseClient<Database>;

const FILES_PREFIX = "https://www.brvm.org/sites/default/files/";
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const AI_TIMEOUT_MS = 110_000;
const FETCH_ALLOWANCE_MS = 25_000;

export interface StatementsResult {
  read: number;
  proposed: number;
  unreadable: number;
  skipped?: string;
  error?: string;
}

/**
 * Fait lire par l'IA les états financiers annuels collectés sur brvm.org qui n'ont pas encore de
 * chiffres enregistrés, et enregistre une PROPOSITION (avec les contrôles de cohérence) que
 * l'administrateur valide ou rejette. Rien n'est publié automatiquement.
 */
export async function analyzeFinancialStatements(db: Service, opts: { budgetMs: number; max: number }): Promise<StatementsResult> {
  const started = Date.now();
  const result: StatementsResult = { read: 0, proposed: 0, unreadable: 0 };
  if (!documentReaderAvailable()) return { ...result, skipped: "IA non configurée" };

  const [{ data: pubs, error }, { data: done }, { data: known }] = await Promise.all([
    db.from("company_publications").select("id, company_id, title, url, published_on").eq("publication_type", "etats_financiers").eq("is_demo", false).gte("published_on", "2019-01-01").order("published_on", { ascending: false }).limit(300),
    db.from("company_financial_proposals").select("publication_id, company_id, fiscal_year, status"),
    db.from("company_financials").select("company_id, fiscal_year, revenue, net_income").eq("is_demo", false),
  ]);
  if (error) return { ...result, error: `publications : ${error.message}` };
  const analysed = new Set((done ?? []).map((d) => d.publication_id));
  // Exercice déjà enregistré, ou déjà proposé (à vérifier ou validé) : rien à relire
  const covered = new Set([...(known ?? []).map((k) => `${k.company_id}:${k.fiscal_year}`), ...(done ?? []).filter((d) => d.status === "a_verifier" || d.status === "valide").map((d) => `${d.company_id}:${d.fiscal_year}`)]);
  const queued = new Set<string>();
  const candidates = (pubs ?? []).filter((p) => {
    const year = reportFiscalYear(p.title);
    const key = `${p.company_id}:${year}`;
    if (!year || !p.url?.startsWith(FILES_PREFIX) || analysed.has(p.id) || covered.has(key) || queued.has(key)) return false;
    queued.add(key);
    return true;
  });
  if (!candidates.length) return { ...result, skipped: "aucun état financier à lire" };

  const client = brvmClient();
  for (const p of candidates.slice(0, opts.max)) {
    if (Date.now() - started + client.waitFor() + FETCH_ALLOWANCE_MS + AI_TIMEOUT_MS > opts.budgetMs) break;
    const year = reportFiscalYear(p.title)!;
    const prior = (known ?? []).find((k) => k.company_id === p.company_id && k.fiscal_year === year - 1);
    // Bénéfice par action du BOC (cours ÷ PER) : seulement pour le dernier exercice publié
    let bocEps: number | null = null;
    if (year >= new Date().getUTCFullYear() - 1) {
      const { data: q } = await db.from("latest_quotes").select("close, per, is_demo").eq("company_id", p.company_id).limit(1).maybeSingle();
      if (q && !q.is_demo && q.close && q.per && Number(q.per) > 0) bocEps = Number(q.close) / Number(q.per);
    }
    const base = { company_id: p.company_id, publication_id: p.id };
    try {
      const file = await client.get(p.url!, "application/pdf", MAX_PDF_BYTES);
      if (!file.type.includes("pdf") && file.body.subarray(0, 4).toString() !== "%PDF") throw new DocumentReadError("Le lien ne renvoie pas un PDF.", "illisible");
      const { data, model } = await extractFromDocuments({
        documents: [{ data: file.body.toString("base64"), mediaType: "application/pdf" }],
        instructions: STATEMENTS_INSTRUCTIONS,
        schema: statementsSchema,
        maxTokens: 4000,
        timeoutMs: AI_TIMEOUT_MS,
        maxRetries: 0,
      });
      result.read++;
      const check = checkStatements(data, { expectedYear: year, prior: prior ? { revenue: prior.revenue === null ? null : Number(prior.revenue), netIncome: prior.net_income === null ? null : Number(prior.net_income) } : null, bocEps });
      if (!check.ok || !check.values) {
        result.unreadable++;
        await db.from("company_financial_proposals").insert({ ...base, status: "illisible", fiscal_year: year, error: (check.reason ?? "Lecture inexploitable.").slice(0, 300), model });
        continue;
      }
      const v = check.values;
      const { error: e } = await db.from("company_financial_proposals").insert({
        ...base,
        status: "a_verifier",
        fiscal_year: v.fiscalYear,
        scope: v.scope,
        revenue_label: v.revenueLabel,
        revenue: v.revenue,
        net_income: v.netIncome,
        equity: v.equity,
        equity_total: v.equityTotal,
        investment_subsidies: v.subsidies,
        regulated_provisions: v.regulatedProvisions,
        shares_outstanding: v.shares,
        unit_label: v.unitLabel,
        pages: v.pages,
        warnings: check.warnings,
        model,
      });
      if (e) throw new Error(`proposition : ${e.message}`);
      result.proposed++;
    } catch (e) {
      if (e instanceof DocumentReadError && e.code !== "service" && e.code !== "non_configure") {
        // Document refusé ou illisible : noté pour ne pas le relire à chaque passage
        result.unreadable++;
        await db.from("company_financial_proposals").insert({ ...base, status: "illisible", fiscal_year: year, error: e.message.slice(0, 300) });
        continue;
      }
      // Erreur passagère (réseau, service d'IA) : le document sera relu au prochain passage
      return { ...result, error: e instanceof Error ? redactErrorMessage(e.message) : "échec" };
    }
  }
  return result;
}
