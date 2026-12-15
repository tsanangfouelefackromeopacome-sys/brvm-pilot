"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { ChartLoading } from "./chart-loading";

/** La bibliothèque de graphiques (lourde) est chargée après le reste de la page. */
const PriceChartPlot = dynamic(() => import("./price-chart-plot").then((m) => m.PriceChartPlot), { ssr: false, loading: ChartLoading });

const PERIODS = [
  { key: "1M", days: 31 },
  { key: "3M", days: 92 },
  { key: "6M", days: 183 },
] as const;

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
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("3M");
  const filtered = useMemo(() => {
    const days = PERIODS.find((p) => p.key === period)!.days;
    if (!data.length) return [];
    const last = Date.parse(`${data[data.length - 1].date}T00:00:00Z`);
    return data.filter((d) => Date.parse(`${d.date}T00:00:00Z`) >= last - days * 86_400_000);
  }, [data, period]);

  if (!data.length) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Aucun historique disponible.</p>;
  }

  return (
    <div>
      <div className="mb-3 flex justify-end gap-1" role="group" aria-label="Période">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            aria-pressed={period === p.key}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              period === p.key ? "bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {p.key}
          </button>
        ))}
      </div>
      <div style={{ height }} role="img" aria-label={`${label} sur la période ${period}`}>
        <PriceChartPlot data={filtered} label={label} unit={unit} />
      </div>
    </div>
  );
}
