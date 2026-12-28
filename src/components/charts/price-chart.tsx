"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { availablePeriods, CHART_PERIODS as PERIODS, lastDays, type ChartPeriodKey as PeriodKey } from "@/lib/market/history";
import { cn } from "@/lib/utils";
import { ChartLoading } from "./chart-loading";

/** La bibliothèque de graphiques (lourde) est chargée après le reste de la page. */
const PriceChartPlot = dynamic(() => import("./price-chart-plot").then((m) => m.PriceChartPlot), { ssr: false, loading: ChartLoading });

export function PriceChart({
  data,
  label = "Cours de clôture",
  unit = "FCFA",
  height = 260,
}: {
  data: { date: string; value: number }[];
  label?: string;
  unit?: "FCFA" | "points";
  height?: number;
}) {
  const periods = useMemo(() => availablePeriods(data), [data]);
  const [chosen, setPeriod] = useState<PeriodKey>("3M");
  // Période retenue : celle choisie si elle a un sens pour cet historique, sinon la plus longue disponible
  const period = periods.includes(chosen) ? chosen : (periods[periods.length - 1] ?? "1M");
  const filtered = useMemo(() => lastDays(data, PERIODS.find((p) => p.key === period)!.days), [data, period]);
  const periodLabel = PERIODS.find((p) => p.key === period)!.label;

  if (!data.length) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Aucun historique disponible.</p>;
  }

  return (
    <div>
      {periods.length > 1 && (
        <div className="mb-3 flex justify-end gap-1" role="group" aria-label="Période">
          {PERIODS.filter((p) => periods.includes(p.key)).map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              title={p.label}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                period === p.key ? "bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.key}
              <span className="sr-only"> ({p.label})</span>
            </button>
          ))}
        </div>
      )}
      <div style={{ height }} role="img" aria-label={`${label} sur ${periodLabel}`}>
        <PriceChartPlot data={filtered} label={label} unit={unit} />
      </div>
    </div>
  );
}
