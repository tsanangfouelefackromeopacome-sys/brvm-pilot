"use client";

import { useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatFCFA, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ChartTooltip } from "./chart-tooltip";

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
  const fillId = `price-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("3M");
  const filtered = useMemo(() => {
    const days = PERIODS.find((p) => p.key === period)!.days;
    if (!data.length) return [];
    const last = Date.parse(`${data[data.length - 1].date}T00:00:00Z`);
    return data.filter((d) => Date.parse(`${d.date}T00:00:00Z`) >= last - days * 86_400_000);
  }, [data, period]);

  const fmt = (v: number) => (unit === "FCFA" ? formatFCFA(v) : `${formatNumber(v, 2)} pts`);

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
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={filtered} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => formatDate(d).replace(/ \d{4}$/, "")}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={formatDate(payload[0].payload.date)}
                    rows={[{ label, value: fmt(payload[0].payload.value), color: "var(--chart-1)" }]}
                  />
                ) : null
              }
            />
            <Area type="monotone" dataKey="value" stroke="var(--chart-1)" strokeWidth={2} fill={`url(#${fillId})`} animationDuration={600} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
