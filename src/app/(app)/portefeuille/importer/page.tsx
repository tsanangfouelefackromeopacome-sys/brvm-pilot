import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { StatementImport } from "@/components/portfolio/statement-import";
import { documentReaderAvailable } from "@/lib/ai/documents";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { importsLeftToday } from "@/server/import/read-document";
import { getPortfolios } from "@/server/queries/portfolio";

export const metadata: Metadata = { title: "Importer un relevé" };

export default async function ImportStatementPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { user } = await requireUser();
  const { p } = await searchParams;
  const supabase = await createClient();
  const [portfolios, { data: securities }, importsLeft] = await Promise.all([
    getPortfolios(),
    supabase.from("securities").select("id, symbol, companies(name)").eq("is_active", true).eq("security_type", "action").order("symbol"),
    importsLeftToday(supabase, user.id, "releve"),
  ]);
  const defaultPortfolioId = portfolios.find((x) => x.id === p)?.id ?? portfolios.find((x) => x.is_default)?.id ?? portfolios[0]?.id ?? "";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Portefeuille"
        title="Importer un relevé de votre SGI"
        description="Envoyez votre relevé de portefeuille, l'historique de vos opérations ou un avis d'opéré : l'IA lit le document et prépare les lignes. Vous les vérifiez et les corrigez avant de les ajouter."
      />
      <StatementImport
        portfolios={portfolios.map((x) => ({ id: x.id, name: x.name }))}
        defaultPortfolioId={defaultPortfolioId}
        securities={(securities ?? []).map((s) => ({ id: s.id, symbol: s.symbol, name: s.companies?.name ?? s.symbol }))}
        aiAvailable={documentReaderAvailable()}
        importsLeft={importsLeft}
      />
    </div>
  );
}
