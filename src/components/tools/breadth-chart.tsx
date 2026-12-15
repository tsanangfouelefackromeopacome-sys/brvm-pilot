"use client";

import dynamic from "next/dynamic";
import { ChartLoading } from "@/components/charts/chart-loading";
import type { BreadthRow } from "@/lib/tools/market-breadth";

/** La bibliothèque de graphiques (lourde) est chargée après le reste de la page. */
const BreadthChartPlot = dynamic(() => import("./breadth-chart-plot").then((m) => m.BreadthChartPlot), { ssr: false, loading: ChartLoading });

/** Barres divergentes : hausses au-dessus de zéro, baisses en dessous, une barre par séance. */
export function BreadthChart({ rows }: { rows: BreadthRow[] }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-positive" aria-hidden /> Actions en hausse
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-negative" aria-hidden /> Actions en baisse
        </span>
      </div>
      <div className="h-64" role="img" aria-label="Nombre d'actions en hausse et en baisse à chaque séance (le détail figure dans le tableau)">
        <BreadthChartPlot rows={rows} />
      </div>
    </div>
  );
}
