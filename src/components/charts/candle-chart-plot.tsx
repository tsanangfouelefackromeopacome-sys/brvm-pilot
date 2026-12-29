"use client";

import { useId } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import type { Candle, CandleInterval } from "@/lib/market/candles";
import { ChartTooltip } from "./chart-tooltip";

const VOLUME_HEIGHT = 110;
const axisTick = { fill: "var(--muted-foreground)", fontSize: 11 };
const MONTHS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

export type CandlePoint = Candle & { range: [number, number] };

function quarter(iso: string) {
  return `T${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
}

export function candleTitle(c: Candle, interval: CandleInterval) {
  if (interval === "jour") return formatDate(c.date);
  if (interval === "semaine") return `Semaine du ${formatDate(c.date)}`;
  if (interval === "mois")
    return `${MONTHS[Number(c.date.slice(5, 7)) - 1]} ${c.date.slice(0, 4)}`;
  return `${quarter(c.date)} ${c.date.slice(0, 4)}`;
}

function tick(iso: string, interval: CandleInterval) {
  if (interval === "mois")
    return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}`;
  if (interval === "trimestre") return `${quarter(iso)} ${iso.slice(2, 4)}`;
  return formatDate(iso).replace(/ \d{4}$/, "");
}

/**
 * Chandelier : corps de l'ouverture à la clôture ; creux (contour vert) si la clôture est au-dessus
 * de l'ouverture, plein (rouge) si elle est en dessous, simple trait si elles sont égales ou sans
 * échange. La forme distingue la hausse de la baisse sans dépendre de la couleur.
 */
function CandleShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: CandlePoint;
}) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload) return null;
  const cx = x + width / 2;
  const w = Math.max(2, Math.min(width * 0.7, 14));
  const { open, close, high, low } = payload;
  if (high === low) {
    return (
      <line
        x1={cx - w / 2}
        x2={cx + w / 2}
        y1={y}
        y2={y}
        stroke="var(--muted-foreground)"
        strokeWidth={1.5}
      />
    );
  }
  const ratio = height / (high - low);
  const top = y + (high - Math.max(open, close)) * ratio;
  const bottom = y + (high - Math.min(open, close)) * ratio;
  const up = close > open;
  const flat = close === open;
  const color = flat
    ? "var(--muted-foreground)"
    : up
      ? "var(--positive)"
      : "var(--negative)";
  return (
    <g>
      <line
        x1={cx}
        x2={cx}
        y1={y}
        y2={y + height}
        stroke={color}
        strokeWidth={1}
      />
      {flat ? (
        <line
          x1={cx - w / 2}
          x2={cx + w / 2}
          y1={top}
          y2={top}
          stroke={color}
          strokeWidth={1.5}
        />
      ) : (
        <rect
          x={cx - w / 2}
          y={top}
          width={w}
          height={Math.max(1, bottom - top)}
          fill={up ? "var(--card)" : color}
          stroke={color}
          strokeWidth={1.25}
        />
      )}
    </g>
  );
}

export function CandleChartPlot({
  data,
  interval,
}: {
  data: CandlePoint[];
  interval: CandleInterval;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const syncId = `candle-sync-${uid}`;
  const content = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: readonly { payload?: unknown }[];
  }) => {
    if (!active || !payload?.length) return null;
    const c = payload[0].payload as CandlePoint;
    const daily = interval === "jour";
    const rows = c.traded
      ? [
          {
            label: daily ? "Ouverture" : "Ouverture (1re séance)",
            value: formatFCFA(c.open),
          },
          {
            label: daily ? "Clôture" : "Clôture (dernière séance)",
            value: formatFCFA(c.close),
          },
          ...(!daily
            ? [
                { label: "Plus haut ouv./clôt.", value: formatFCFA(c.high) },
                { label: "Plus bas ouv./clôt.", value: formatFCFA(c.low) },
              ]
            : []),
          {
            label: daily ? "Clôture / ouverture" : "Variation sur la période",
            value: formatPct((c.close / c.open - 1) * 100, { signed: true }),
          },
          { label: "Titres échangés", value: formatNumber(c.volume) },
          ...(!daily
            ? [
                {
                  label: "Séances avec échanges",
                  value: `${c.traded} sur ${c.sessions}`,
                },
              ]
            : []),
        ]
      : [
          { label: "Cours (inchangé)", value: formatFCFA(c.close) },
          { label: "Échanges", value: "aucun" },
        ];
    return <ChartTooltip title={candleTitle(c, interval)} rows={rows} />;
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            syncId={syncId}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="20%"
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="date" hide />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatNumber(v)}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              content={content}
            />
            <Bar
              dataKey="range"
              shape={CandleShape}
              minPointSize={1}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div style={{ height: VOLUME_HEIGHT }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            syncId={syncId}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="20%"
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => tick(d, interval)}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              minTickGap={36}
            />
            <YAxis
              tickFormatter={(v: number) =>
                v >= 1e6
                  ? `${formatNumber(v / 1e6)} M`
                  : v >= 1e3
                    ? `${formatNumber(v / 1e3)} k`
                    : formatNumber(v)
              }
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={56}
              allowDecimals={false}
            />
            {/* Curseur seul : l'infobulle s'affiche une fois, sur les chandeliers (graphiques synchronisés) */}
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              content={() => null}
            />
            <Bar
              dataKey="volume"
              fill="var(--chart-3)"
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
