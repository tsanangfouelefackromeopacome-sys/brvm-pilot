import type { Metadata } from "next";
import { CapitalGainCalculator } from "@/components/tools/capital-gain-calculator";
import { ToolShell } from "@/components/tools/tool-shell";
import { getLatestQuotes } from "@/server/queries/market";

export const metadata: Metadata = { title: "Plus ou moins-value d'une action" };

export default async function CapitalGainPage() {
  const quotes = await getLatestQuotes();
  const options = quotes
    .map((q) => ({ symbol: q.symbol, companyName: q.companyName, close: q.close, priceDate: q.priceDate, isDemo: q.isDemo }))
    .sort((a, b) => a.companyName.localeCompare(b.companyName, "fr"));
  return (
    <ToolShell slug="plus-ou-moins-value">
      <CapitalGainCalculator quotes={options} />
    </ToolShell>
  );
}
