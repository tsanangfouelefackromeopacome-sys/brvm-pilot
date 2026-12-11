"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactFCFA, formatDate, formatFCFA } from "@/lib/format";
import { ChartTooltip } from "./chart-tooltip";

const SERIES = [
  { key: "marketValue", label: "Valeur de marché", color: "var(--chart-1)" },
  { key: "costBasis", label: "Coût de revient", color: "var(--chart-2)" },
] as const;

export function PortfolioTimelineChart({ data }: { data: { date: string; marketValue: number; costBasis: number }[] }) {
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
      </div>
    </div>
  );
}
