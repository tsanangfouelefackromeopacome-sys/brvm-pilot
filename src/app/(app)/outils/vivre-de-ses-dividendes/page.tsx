import type { Metadata } from "next";
import { DividendGoalCalculator } from "@/components/tools/dividend-goal-calculator";
import { ToolShell } from "@/components/tools/tool-shell";
import { getLatestMarketSession } from "@/server/queries/market";

export const metadata: Metadata = { title: "Vivre de ses dividendes" };

export default async function DividendGoalPage() {
  const session = await getLatestMarketSession();
  const marketNetYield = session?.marketNetYield != null ? { value: session.marketNetYield, date: session.sessionDate } : null;
  return (
    <ToolShell slug="vivre-de-ses-dividendes">
      <DividendGoalCalculator marketNetYield={marketNetYield} />
    </ToolShell>
  );
}
