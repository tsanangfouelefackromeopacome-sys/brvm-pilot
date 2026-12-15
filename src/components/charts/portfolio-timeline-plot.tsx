"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactFCFA, formatDate, formatFCFA } from "@/lib/format";
import { ChartTooltip } from "./chart-tooltip";
import { PORTFOLIO_SERIES as SERIES, type PortfolioPoint } from "./portfolio-series";

/** Tracé de l'évolution du portefeuille, chargé à part par PortfolioTimelineChart. */
export function PortfolioTimelinePlot({ data }: { data: PortfolioPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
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
          tickFormatter={(v: number) => formatCompactFCFA(v).replace(" FCFA", "")}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={52}
          domain={["auto", "auto"]}
        />
        <Tooltip
          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <ChartTooltip
                title={formatDate(payload[0].payload.date)}
                rows={SERIES.map((s) => ({ label: s.label, value: formatFCFA(payload[0].payload[s.key]), color: s.color }))}
              />
            ) : null
          }
        />
        {SERIES.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            stroke={s.color}
            strokeWidth={2}
            dot={false}
            animationDuration={600}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
            strokeDasharray={s.key === "costBasis" ? "5 4" : undefined}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
