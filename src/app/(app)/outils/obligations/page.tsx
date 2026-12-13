import type { Metadata } from "next";
import { BondCalculator } from "@/components/tools/bond-calculator";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = { title: "Intérêts d'une obligation" };

export default function BondsPage() {
  return (
    <ToolShell slug="obligations">
      <BondCalculator />
    </ToolShell>
  );
}
