import type { Metadata } from "next";
import { CompoundCalculator } from "@/components/tools/compound-calculator";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = { title: "Calculatrice des intérêts composés" };

export default function CompoundPage() {
  return (
    <ToolShell slug="interets-composes">
      <CompoundCalculator />
    </ToolShell>
  );
}
