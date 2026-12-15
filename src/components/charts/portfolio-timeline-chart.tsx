"use client";

import dynamic from "next/dynamic";
import { ChartLoading } from "./chart-loading";
import { PORTFOLIO_SERIES as SERIES, type PortfolioPoint } from "./portfolio-series";

/** La bibliothèque de graphiques (lourde) est chargée après le reste de la page. */
const PortfolioTimelinePlot = dynamic(() => import("./portfolio-timeline-plot").then((m) => m.PortfolioTimelinePlot), { ssr: false, loading: ChartLoading });

export function PortfolioTimelineChart({ data }: { data: PortfolioPoint[] }) {
  if (data.length < 2) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Pas encore assez d&apos;historique pour tracer l&apos;évolution.</p>;
  }
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground" aria-label="Légende">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="h-64" role="img" aria-label="Évolution de la valeur du portefeuille et de son coût de revient">
        <PortfolioTimelinePlot data={data} />
      </div>
    </div>
  );
}
