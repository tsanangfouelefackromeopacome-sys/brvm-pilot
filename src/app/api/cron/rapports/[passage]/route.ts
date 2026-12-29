import { todayISO } from "@/lib/format";
import { redactErrorMessage } from "@/lib/security/redact";
import { createServiceClient } from "@/lib/supabase/admin";
import { verifyCronRequest } from "@/server/jobs/auth";
import { collectCompanyReports } from "@/server/jobs/company-reports";
import { analyzeFinancialStatements } from "@/server/jobs/financial-statements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Rapports des sociétés cotées (brvm.org › Rapports sociétés cotées), plusieurs fois par jour :
 *  1. collecte des nouveaux documents (10 s entre deux pages, voir robots.txt) ;
 *  2. lecture par l'IA d'un ou deux états financiers annuels : chiffres PROPOSÉS à
 *     l'administrateur, jamais publiés sans sa validation.
 */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ passage: string }> },
) {
  const denied = verifyCronRequest(request);
  if (denied) return denied;
  const { passage } = await ctx.params;
  if (!/^[1-6]$/.test(passage))
    return Response.json({ error: "Passage inconnu." }, { status: 404 });
  const db = createServiceClient();
  try {
    const started = Date.now();
    const reports = await collectCompanyReports(db, todayISO(), {
      budgetMs: 150_000,
    });
    const statements = await analyzeFinancialStatements(db, {
      budgetMs: 285_000 - (Date.now() - started),
      max: 2,
    });
    return Response.json(
      { passage, reports, statements },
      {
        status: reports.error || statements.error ? 502 : 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return Response.json(
      {
        passage,
        error:
          error instanceof Error ? redactErrorMessage(error.message) : "échec",
      },
      { status: 500 },
    );
  }
}
