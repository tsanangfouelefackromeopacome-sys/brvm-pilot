import { REPORT_SLUG_RE, reportFileName, reportImagePath, type ReportData } from "@/lib/market/reports";
import { createClient } from "@/lib/supabase/server";
import { publicSiteUrl } from "@/lib/site";
import { renderReportCard } from "@/server/report-card";
import { anonReportsClient } from "@/server/queries/reports";

export const runtime = "nodejs";

const COLUMNS = "slug, data, status, updated_at";

/**
 * Image d'un bilan du marché (PNG 1080 × 1350), à télécharger ou partager.
 * Lecture sans session (bilans publiés) : l'image peut être mise en cache par le CDN.
 * Un bilan masqué n'est visible que par un administrateur, sans cache.
 * ?v=… : version (date de modification) ; ?telecharger=1 : téléchargement.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!REPORT_SLUG_RE.test(slug)) return new Response("Bilan introuvable.", { status: 404 });

  let { data: report } = await anonReportsClient().from("market_reports").select(COLUMNS).eq("slug", slug).eq("status", "publie").maybeSingle();
  let isPublic = Boolean(report);
  if (!report) {
    // Aperçu d'un bilan masqué : réservé aux administrateurs (règles d'accès de la base)
    ({ data: report } = await (await createClient()).from("market_reports").select(COLUMNS).eq("slug", slug).maybeSingle());
    isPublic = false;
  }
  if (!report) return new Response("Bilan introuvable.", { status: 404 });

  const search = new URL(request.url).searchParams;
  const download = search.get("telecharger") === "1";
  const canonical = reportImagePath(report, download);
  const requested = search.get("v");
  // Version périmée ou inventée : redirection vers l'image à jour (évite de régénérer pour rien)
  if (requested !== null && !canonical.includes(`v=${requested}&`) && !canonical.endsWith(`v=${requested}`)) {
    return new Response(null, { status: 307, headers: { Location: canonical, "Cache-Control": "no-store" } });
  }

  const headers: Record<string, string> = {
    "Cache-Control": !isPublic ? "private, no-store" : requested !== null ? "public, max-age=86400, s-maxage=31536000, immutable" : "public, max-age=300, s-maxage=300",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${reportFileName(report.slug)}"`;
  return renderReportCard(report.data as unknown as ReportData, { host: new URL(publicSiteUrl()).host, headers });
}
