"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { formatDate, formatPct } from "@/lib/format";
import { VERDICT_LABEL, type BreadthRow } from "@/lib/tools/market-breadth";

/** Barres divergentes : hausses au-dessus de zéro, baisses en dessous, une barre par séance. */
export function BreadthChart({ rows }: { rows: BreadthRow[] }) {
  const data = rows.map((r) => ({ ...r, downNeg: -r.down }));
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
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} stackOffset="sign" margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="25%">
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => formatDate(d).replace(/ \d{4}$/, "")}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis tickFormatter={(v: number) => String(Math.abs(v))} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={32} allowDecimals={false} />
            <ReferenceLine y={0} stroke="var(--border)" />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as BreadthRow;
                return (
                  <ChartTooltip
                    title={`${formatDate(r.date)} · ${VERDICT_LABEL[r.verdict]}`}
                    rows={[
                      { label: "En hausse", value: String(r.up), color: "var(--positive)" },
                      { label: "En baisse", value: String(r.down), color: "var(--negative)" },
                      { label: "Inchangées", value: String(r.flat) },
                      { label: "BRVM Composite", value: r.indexChangePct != null ? formatPct(r.indexChangePct, { signed: true }) : "—" },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="up" stackId="s" fill="var(--positive)" radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={500} />
            <Bar dataKey="downNeg" stackId="s" fill="var(--negative)" radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={500} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
