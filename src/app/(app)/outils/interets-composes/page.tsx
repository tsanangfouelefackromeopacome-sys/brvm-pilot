import type { Metadata } from "next";
import { CompoundCalculator } from "@/components/tools/compound-calculator";
import { ToolShell } from "@/components/tools/tool-shell";
import { todayISO } from "@/lib/format";
import { toToolStocks } from "@/lib/tools/real-stock";
import { getLatestQuotes } from "@/server/queries/market";

export const metadata: Metadata = { title: "Calculatrice des intérêts composés" };

export default async function CompoundPage() {
  const quotes = await getLatestQuotes();
  return (
    <ToolShell slug="interets-composes">
      <CompoundCalculator stocks={toToolStocks(quotes, todayISO())} />
    </ToolShell>
  );
}
