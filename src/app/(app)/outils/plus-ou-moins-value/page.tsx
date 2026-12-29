import type { Metadata } from "next";
import { CapitalGainCalculator } from "@/components/tools/capital-gain-calculator";
import { ToolShell } from "@/components/tools/tool-shell";
import { todayISO } from "@/lib/format";
import { toToolStocks } from "@/lib/tools/real-stock";
import { getLatestQuotes } from "@/server/queries/market";

export const metadata: Metadata = { title: "Plus ou moins-value d'une action" };

export default async function CapitalGainPage() {
  const quotes = await getLatestQuotes();
  const options = toToolStocks(quotes, todayISO());
  return (
    <ToolShell slug="plus-ou-moins-value">
      <CapitalGainCalculator quotes={options} />
    </ToolShell>
  );
}
