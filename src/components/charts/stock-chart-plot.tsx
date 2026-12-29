"use client";

import { useId } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate, formatFCFA, formatNumber } from "@/lib/format";
import { ChartTooltip } from "./chart-tooltip";
import type { Overlay, Panel, StockChartPoint } from "./stock-chart";

const PANEL_HEIGHT = 120;
const axisTick = { fill: "var(--muted-foreground)", fontSize: 11 };
const shortDate = (d: string) => formatDate(d).replace(/ \d{4}$/, "");

/** Tracé du cours et des indicateurs (bibliothèque de graphiques chargée à part, comme PriceChartPlot). */
export function StockChartPlot({
  data,
  label,
  overlays,
  panel,
}: {
  data: StockChartPoint[];
  label: string;
  overlays: Overlay[];
  panel: Panel | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const fillId = `stock-fill-${uid}`;
  const syncId = `stock-sync-${uid}`;
  const has = (o: Overlay) => overlays.includes(o);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            syncId={syncId}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--chart-1)"
                  stopOpacity={0.28}
                />
                <stop
                  offset="100%"
                  stopColor="var(--chart-1)"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
              hide={Boolean(panel)}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              cursor={{
                stroke: "var(--muted-foreground)",
                strokeDasharray: "3 3",
              }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as StockChartPoint;
                const rows = [
                  {
                    label,
                    value: formatFCFA(p.close),
                    color: "var(--chart-1)",
                  },
                ];
                if (has("sma20") && p.sma20 !== null)
                  rows.push({
                    label: "MM 20",
                    value: formatFCFA(p.sma20),
                    color: "var(--chart-2)",
                  });
                if (has("sma50") && p.sma50 !== null)
                  rows.push({
                    label: "MM 50",
                    value: formatFCFA(p.sma50),
                    color: "var(--chart-4)",
                  });
                if (
                  has("bollinger") &&
                  p.bbUpper !== null &&
                  p.bbLower !== null
                ) {
                  rows.push({
                    label: "Bollinger haute",
                    value: formatFCFA(Math.round(p.bbUpper)),
                    color: "var(--chart-3)",
                  });
                  rows.push({
                    label: "Bollinger basse",
                    value: formatFCFA(Math.round(p.bbLower)),
                    color: "var(--chart-3)",
                  });
                }
                if (panel === "rsi" && p.rsi !== null)
                  rows.push({
                    label: "RSI 14",
                    value: formatNumber(p.rsi, 2),
                    color: "var(--chart-2)",
                  });
                if (panel === "macd" && p.macd !== null) {
                  rows.push({
                    label: "MACD",
                    value: formatNumber(p.macd, 2),
                    color: "var(--chart-2)",
                  });
                  if (p.signal !== null)
                    rows.push({
                      label: "Signal",
                      value: formatNumber(p.signal, 2),
                      color: "var(--chart-5)",
                    });
                }
                return <ChartTooltip title={formatDate(p.date)} rows={rows} />;
              }}
            />
            <Area
              type="monotone"
              dataKey="close"
              stroke="var(--chart-1)"
              strokeWidth={2}
              fill={`url(#${fillId})`}
              animationDuration={600}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
            />
            {has("bollinger") && (
              <Line
                type="monotone"
                dataKey="bbUpper"
                stroke="var(--chart-3)"
                strokeWidth={1.5}
                strokeDasharray="2 3"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {has("bollinger") && (
              <Line
                type="monotone"
                dataKey="bbLower"
                stroke="var(--chart-3)"
                strokeWidth={1.5}
                strokeDasharray="2 3"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {has("sma20") && (
              <Line
                type="monotone"
                dataKey="sma20"
                stroke="var(--chart-2)"
                strokeWidth={2}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {has("sma50") && (
              <Line
                type="monotone"
                dataKey="sma50"
                stroke="var(--chart-4)"
                strokeWidth={2}
                strokeDasharray="6 3"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {panel && (
        <div style={{ height: PANEL_HEIGHT }} className="mt-2 border-t pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={data}
              syncId={syncId}
              margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="date"
                tickFormatter={shortDate}
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                minTickGap={40}
              />
              {panel === "rsi" ? (
                <>
                  <YAxis
                    domain={[0, 100]}
                    ticks={[30, 70]}
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <ReferenceLine
                    y={70}
                    stroke="var(--muted-foreground)"
                    strokeDasharray="3 3"
                  />
                  <ReferenceLine
                    y={30}
                    stroke="var(--muted-foreground)"
                    strokeDasharray="3 3"
                  />
                  <Line
                    type="monotone"
                    dataKey="rsi"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </>
              ) : (
                <>
                  <YAxis
                    domain={["auto", "auto"]}
                    tickFormatter={(v: number) => formatNumber(v)}
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <ReferenceLine y={0} stroke="var(--muted-foreground)" />
                  <Bar
                    dataKey="histogram"
                    fill="var(--chart-3)"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="macd"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="signal"
                    stroke="var(--chart-5)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </>
              )}
              <Tooltip
                content={() => null}
                cursor={{
                  stroke: "var(--muted-foreground)",
                  strokeDasharray: "3 3",
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
