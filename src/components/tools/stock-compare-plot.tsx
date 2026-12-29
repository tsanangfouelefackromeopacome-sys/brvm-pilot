"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { formatDate, formatNumber } from "@/lib/format";
import type { Base100Row } from "@/lib/market/compare";
import { COMPARE_COLORS, COMPARE_DASH } from "./compare-colors";

const axisTick = { fill: "var(--muted-foreground)", fontSize: 11 };

/** Courbes en base 100 (bibliothèque de graphiques chargée à part). */
export function ComparePlot({
  rows,
  symbols,
}: {
  rows: Base100Row[];
  symbols: string[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis
          dataKey="date"
          tickFormatter={(d: string) => formatDate(d).replace(/ \d{4}$/, "")}
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          minTickGap={40}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(v: number) => formatNumber(v)}
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          width={44}
        />
        <ReferenceLine
          y={100}
          stroke="var(--muted-foreground)"
          strokeDasharray="3 3"
        />
        <Tooltip
          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const row = payload[0].payload as Base100Row;
            return (
              <ChartTooltip
                title={formatDate(row.date)}
                rows={symbols.map((s, i) => ({
                  label: s,
                  value: formatNumber(Number(row[s]), 2),
                  color: COMPARE_COLORS[i],
                }))}
              />
            );
          }}
        />
        {symbols.map((s, i) => (
          <Line
            key={s}
            type="monotone"
            dataKey={s}
            stroke={COMPARE_COLORS[i]}
            strokeWidth={2}
            strokeDasharray={COMPARE_DASH[i]}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
