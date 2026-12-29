"use client";

import { useId } from "react";
import {
  Bar,
  Cell,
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

/** Couleur d'un chandelier et de sa barre de volume : vert en hausse, rouge en baisse, gris sinon. */
export function candleColor(c: Pick<Candle, "open" | "close" | "traded">) {
  if (!c.traded || c.close === c.open) return "var(--muted-foreground)";
  return c.close > c.open ? "var(--candle-up)" : "var(--candle-down)";
}

/**
 * Couleur d'une barre de volume : mouvement du marché (variation officielle de la séance, ou clôture
 * comparée à la période précédente) ; vert en hausse, rouge en baisse, gris si inchangé.
 */
export function moveColor(
  c: Pick<Candle, "open" | "close" | "traded" | "change">,
) {
  if (c.change === null) return candleColor(c);
  if (c.change > 0) return "var(--candle-up)";
  if (c.change < 0) return "var(--candle-down)";
  return "var(--muted-foreground)";
}

/**
 * Chandelier plein : vert si la clôture est au-dessus de l'ouverture, rouge si elle est en dessous,
 * simple trait si elles sont égales ou sans échange. Mèche de la même couleur (semaine, mois,
 * trimestre). Vert et rouge choisis assez différents en clarté pour rester distincts des daltoniens.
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
  const w = Math.max(2, Math.min(width * 0.8, 22));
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
  const flat = close === open;
  const color = candleColor(payload);
  return (
    <g>
      <line
        x1={cx}
        x2={cx}
        y1={y}
        y2={y + height}
        stroke={color}
        strokeWidth={1.25}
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
          fill={color}
          stroke={color}
          strokeWidth={0.5}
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
            label: daily
              ? "Variation de la séance (BOC)"
              : "Variation sur la période",
            value: formatPct(c.change, { signed: true }),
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
              radius={[1, 1, 0, 0]}
              isAnimationActive={false}
            >
              {data.map((c) => (
                <Cell key={c.date} fill={moveColor(c)} fillOpacity={0.85} />
              ))}
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
