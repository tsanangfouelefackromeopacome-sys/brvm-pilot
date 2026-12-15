"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate, formatFCFA, formatNumber } from "@/lib/format";
import { ChartTooltip } from "./chart-tooltip";

/**
 * Tracé du cours (bibliothèque de graphiques). Chargé à part par PriceChart, après le reste
 * de la page, pour alléger le premier affichage sur téléphone.
 */
export function PriceChartPlot({ data, label, unit }: { data: { date: string; value: number }[]; label: string; unit: "FCFA" | "points" }) {
  const fillId = `price-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fmt = (v: number) => (unit === "FCFA" ? formatFCFA(v) : `${formatNumber(v, 2)} pts`);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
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
  );
}
