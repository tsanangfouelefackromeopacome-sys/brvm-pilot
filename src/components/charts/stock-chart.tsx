"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { InfoHint } from "@/components/common/info-hint";
import {
  bollinger,
  macd,
  MIN_SESSIONS,
  rsi,
  sma,
} from "@/lib/market/indicators";
import {
  availablePeriods,
  CHART_PERIODS as PERIODS,
  lastDays,
  type ChartPeriodKey as PeriodKey,
} from "@/lib/market/history";
import {
  buildCandles,
  type CandleInterval,
  type OhlcRow,
} from "@/lib/market/candles";
import { formatFCFA, formatNumber, formatPct, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ChartLoading } from "./chart-loading";

const StockChartPlot = dynamic(
  () => import("./stock-chart-plot").then((m) => m.StockChartPlot),
  { ssr: false, loading: ChartLoading },
);

const CandleChartPlot = dynamic(
  () => import("./candle-chart-plot").then((m) => m.CandleChartPlot),
  { ssr: false, loading: ChartLoading },
);

const INTERVALS: { key: CandleInterval; label: string }[] = [
  { key: "jour", label: "Jour" },
  { key: "semaine", label: "Semaine" },
  { key: "mois", label: "Mois" },
  { key: "trimestre", label: "Trimestre" },
];
const VOLUME_HEIGHT = 110;

export type Overlay = "sma20" | "sma50" | "bollinger";
export type Panel = "rsi" | "macd";

export interface StockChartPoint {
  date: string;
  close: number;
  sma20: number | null;
  sma50: number | null;
  bbUpper: number | null;
  bbLower: number | null;
  rsi: number | null;
  macd: number | null;
  signal: number | null;
  histogram: number | null;
}

/** Échantillon de trait de la légende : couleur et pointillés identiques au graphique. */
const SWATCH: Record<Overlay | Panel, { color: string; dash?: string }> = {
  sma20: { color: "var(--chart-2)" },
  sma50: { color: "var(--chart-4)", dash: "6 3" },
  bollinger: { color: "var(--chart-3)", dash: "2 3" },
  rsi: { color: "var(--chart-2)" },
  macd: { color: "var(--chart-2)" },
};

const OVERLAYS: { key: Overlay; label: string; min: number; hint: string }[] = [
  {
    key: "sma20",
    label: "MM 20",
    min: MIN_SESSIONS.sma20,
    hint: "Moyenne mobile 20 séances : moyenne des 20 dernières clôtures, recalculée chaque jour. Elle lisse les variations pour montrer la tendance d'environ un mois de bourse.",
  },
  {
    key: "sma50",
    label: "MM 50",
    min: MIN_SESSIONS.sma50,
    hint: "Moyenne mobile 50 séances : moyenne des 50 dernières clôtures (environ deux mois et demi de bourse). Plus lente que la MM 20, elle montre la tendance de fond.",
  },
  {
    key: "bollinger",
    label: "Bollinger",
    min: MIN_SESSIONS.bollinger,
    hint: "Bandes de Bollinger : moyenne des 20 dernières clôtures plus ou moins deux écarts-types. Les bandes s'écartent quand le cours varie beaucoup et se resserrent quand il est calme.",
  },
];

const PANELS: { key: Panel; label: string; min: number; hint: string }[] = [
  {
    key: "rsi",
    label: "RSI",
    min: MIN_SESSIONS.rsi,
    hint: "RSI 14 (méthode de Wilder) : compare les hausses et les baisses des 14 dernières séances, sur une échelle de 0 à 100. Les repères 30 et 70 sont ceux utilisés traditionnellement ; ce ne sont pas des signaux d'achat ou de vente.",
  },
  {
    key: "macd",
    label: "MACD",
    min: MIN_SESSIONS.macd,
    hint: "MACD 12-26-9 : écart entre les moyennes exponentielles 12 et 26 séances, avec sa propre moyenne sur 9 séances (ligne de signal). Les barres montrent l'écart entre les deux lignes.",
  },
];

/**
 * Graphique de la fiche action : cours de clôture et, à la demande, indicateurs techniques calculés
 * sur toutes les clôtures disponibles (puis affichés sur la période choisie). Sans indicateur coché,
 * même tracé que le graphique de cours habituel.
 */
export function StockChart({
  data,
  ohlc,
  label,
  height = 260,
}: {
  data: { date: string; close: number }[];
  /** Ouvertures, clôtures et volumes (ajustés des fractionnements) pour les chandeliers */
  ohlc?: OhlcRow[];
  label: string;
  height?: number;
}) {
  const periods = useMemo(() => availablePeriods(data), [data]);
  const [chosen, setPeriod] = useState<PeriodKey>("3M");
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [mode, setMode] = useState<"courbe" | "chandeliers">("courbe");
  const [candleInterval, setCandleInterval] = useState<CandleInterval>("jour");
  const canCandle = Boolean(ohlc?.some((r) => r.open !== null));
  const period = periods.includes(chosen)
    ? chosen
    : (periods[periods.length - 1] ?? "1M");
  const periodLabel = PERIODS.find((p) => p.key === period)!.label;

  const points = useMemo<StockChartPoint[]>(() => {
    const closes = data.map((d) => d.close);
    const m20 = sma(closes, 20);
    const m50 = sma(closes, 50);
    const bb = bollinger(closes, 20, 2);
    const r = rsi(closes, 14);
    const m = macd(closes);
    return data.map((d, i) => ({
      date: d.date,
      close: d.close,
      sma20: m20[i],
      sma50: m50[i],
      bbUpper: bb.upper[i],
      bbLower: bb.lower[i],
      rsi: r[i],
      macd: m.macd[i],
      signal: m.signal[i],
      histogram: m.histogram[i],
    }));
  }, [data]);
  const filtered = useMemo(
    () => lastDays(points, PERIODS.find((p) => p.key === period)!.days),
    [points, period],
  );
  const candles = useMemo(
    () =>
      lastDays(
        (ohlc ? buildCandles(ohlc, candleInterval) : []).map((c) => ({
          ...c,
          range: [c.low, c.high] as [number, number],
        })),
        PERIODS.find((p) => p.key === period)!.days,
      ),
    [ohlc, candleInterval, period],
  );
  const candleMode = mode === "chandeliers" && canCandle;
  // Variation sur la période affichée : de la clôture qui précède la période à la dernière clôture
  const periodMove = (() => {
    if (!ohlc?.length || !candles.length) return null;
    const start = candles[0].date;
    const before = [...ohlc].reverse().find((r) => r.date < start);
    const inside = ohlc.filter((r) => r.date >= start);
    if (!inside.length) return null;
    const from = before?.close ?? inside[0].close;
    const to = inside[inside.length - 1].close;
    return {
      from,
      to,
      pct: from > 0 ? (to / from - 1) * 100 : null,
      volume: inside.reduce((s, r) => s + (r.volume ?? 0), 0),
    };
  })();

  if (!data.length)
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        Aucun historique disponible.
      </p>
    );

  const toggle = (key: Overlay) =>
    setOverlays((list) =>
      list.includes(key) ? list.filter((k) => k !== key) : [...list, key],
    );
  const active = [
    ...OVERLAYS.filter((o) => overlays.includes(o.key)),
    ...PANELS.filter((p) => p.key === panel),
  ];
  const chip = (on: boolean, disabled: boolean) =>
    cn(
      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
      on
        ? "border-gold/50 bg-gold-soft text-gold-text"
        : "text-muted-foreground hover:text-foreground",
      disabled && "hover:text-muted-foreground",
    );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {canCandle && (
          <div
            className="flex w-full flex-wrap items-center gap-1"
            role="group"
            aria-label="Type de graphique"
          >
            {(["courbe", "chandeliers"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={chip(mode === m, false)}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m === "courbe" ? "Courbe" : "Chandeliers"}
              </button>
            ))}
            {candleMode && (
              <span
                className="ml-2 flex flex-wrap gap-1"
                role="group"
                aria-label="Durée d'un chandelier"
              >
                {INTERVALS.map((i) => (
                  <button
                    key={i.key}
                    type="button"
                    className={chip(candleInterval === i.key, false)}
                    aria-pressed={candleInterval === i.key}
                    onClick={() => setCandleInterval(i.key)}
                  >
                    {i.label}
                  </button>
                ))}
              </span>
            )}
          </div>
        )}
        <div
          className={cn(
            "flex flex-wrap items-center gap-1",
            candleMode && "hidden",
          )}
          role="group"
          aria-label="Indicateurs techniques"
        >
          {OVERLAYS.map((o) => (
            <button
              key={o.key}
              type="button"
              className={chip(overlays.includes(o.key), data.length < o.min)}
              aria-pressed={overlays.includes(o.key)}
              disabled={data.length < o.min}
              title={
                data.length < o.min
                  ? `Il faut au moins ${o.min} séances`
                  : undefined
              }
              onClick={() => toggle(o.key)}
            >
              {o.label}
            </button>
          ))}
          {PANELS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={chip(panel === p.key, data.length < p.min)}
              aria-pressed={panel === p.key}
              disabled={data.length < p.min}
              title={
                data.length < p.min
                  ? `Il faut au moins ${p.min} séances`
                  : undefined
              }
              onClick={() => setPanel((cur) => (cur === p.key ? null : p.key))}
            >
              {p.label}
            </button>
          ))}
        </div>
        {periods.length > 1 && (
          <div className="flex gap-1" role="group" aria-label="Période">
            {PERIODS.filter((p) => periods.includes(p.key)).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                aria-pressed={period === p.key}
                title={p.label}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  period === p.key
                    ? "bg-gold-soft text-gold-text"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.key}
                <span className="sr-only"> ({p.label})</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {candleMode ? (
        <>
          {periodMove && (
            <p className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span>
                Variation sur la période :{" "}
                <span
                  className={cn(
                    "tabular font-semibold",
                    trendClass(periodMove.pct),
                  )}
                >
                  {formatPct(periodMove.pct, { signed: true })}
                </span>{" "}
                (de {formatFCFA(periodMove.from)} à {formatFCFA(periodMove.to)})
              </span>
              <span>
                Titres échangés sur la période :{" "}
                <span className="tabular font-semibold text-foreground">
                  {formatNumber(periodMove.volume)}
                </span>
              </span>
            </p>
          )}
          <div
            style={{ height: height + VOLUME_HEIGHT }}
            role="img"
            aria-label={`${label} en chandeliers (${INTERVALS.find((i) => i.key === candleInterval)!.label.toLowerCase()}) sur ${periodLabel}, avec les volumes`}
          >
            <CandleChartPlot data={candles} interval={candleInterval} />
          </div>
          <p className="mt-3 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            Corps des chandeliers : cours d&apos;ouverture et de clôture publiés
            par le Bulletin Officiel de la Cote. Le plus haut et le plus bas de
            chaque séance ne sont pas publiés : en vue Jour, les chandeliers
            n&apos;ont donc pas de mèche ; en Semaine, Mois et Trimestre, les
            mèches vont jusqu&apos;au plus haut et au plus bas des cours
            d&apos;ouverture et de clôture de la période (les extrêmes atteints
            pendant les séances peuvent être plus larges). Vert : clôture
            au-dessus de l&apos;ouverture ; rouge : en dessous ; trait gris :
            cours inchangé ou aucun échange. Barres de volume : vertes quand le
            cours a monté (variation officielle de la séance, ou clôture comparée
            à la période précédente), rouges quand il a baissé, grises quand il
            est inchangé.
          </p>
        </>
      ) : (
        <div
          style={{ height: panel ? height + 120 : height }}
          role="img"
          aria-label={`${label} sur ${periodLabel}${active.length ? `, avec ${active.map((a) => a.label).join(", ")}` : ""}`}
        >
          <StockChartPlot
            data={filtered}
            label={label}
            overlays={overlays}
            panel={panel}
          />
        </div>
      )}
      {!candleMode && active.length > 0 && (
        <div className="mt-3 space-y-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {active.map((a) => (
              <li key={a.key} className="flex items-center gap-1.5">
                <svg width="18" height="6" aria-hidden className="shrink-0">
                  <line
                    x1="0"
                    y1="3"
                    x2="18"
                    y2="3"
                    stroke={SWATCH[a.key].color}
                    strokeWidth="2"
                    strokeDasharray={SWATCH[a.key].dash}
                  />
                </svg>
                <span className="font-medium text-foreground">{a.label}</span>
                <InfoHint label={`Explication : ${a.label}`} text={a.hint} />
              </li>
            ))}
          </ul>
          <p>
            Calculés sur les cours de clôture du Bulletin Officiel de la Cote
            (les plus hauts et plus bas de séance ne sont pas publiés). Sur une
            action peu échangée, ils sont moins significatifs. Ce sont des
            repères de lecture, pas des conseils d'achat ou de vente.
          </p>
        </div>
      )}
    </div>
  );
}
