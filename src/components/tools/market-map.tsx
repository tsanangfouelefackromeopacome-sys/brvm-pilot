"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface MapQuote {
  symbol: string;
  companyName: string;
  sector: string;
  changePct: number | null;
  ytdChangePct: number | null;
  suspended: boolean;
}

type Period = "jour" | "annee";

/** Paliers de couleur (en % de variation) : intensité croissante, vert pour la hausse, rouge pour la baisse */
const STEPS = [
  { max: 1, mix: 18 },
  { max: 3, mix: 32 },
  { max: 5, mix: 48 },
  { max: Infinity, mix: 64 },
];
const YEAR_STEPS = [
  { max: 5, mix: 18 },
  { max: 15, mix: 32 },
  { max: 30, mix: 48 },
  { max: Infinity, mix: 64 },
];

function tileStyle(value: number | null, period: Period): React.CSSProperties {
  if (value == null || value === 0) return { background: "var(--muted)" };
  const steps = period === "jour" ? STEPS : YEAR_STEPS;
  const mix = steps.find((s) => Math.abs(value) <= s.max)!.mix;
  const color = value > 0 ? "var(--positive)" : "var(--negative)";
  return { background: `color-mix(in oklab, ${color} ${mix}%, var(--card))` };
}

export function MarketMap({ quotes }: { quotes: MapQuote[] }) {
  const hasYtd = quotes.some((q) => q.ytdChangePct != null);
  const [period, setPeriod] = useState<Period>("jour");
  const value = (q: MapQuote) => (period === "jour" ? q.changePct : q.ytdChangePct);

  const sectors = useMemo(() => {
    const groups = new Map<string, MapQuote[]>();
    for (const q of quotes) groups.set(q.sector, [...(groups.get(q.sector) ?? []), q]);
    return [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "fr"));
  }, [quotes]);

  const steps = period === "jour" ? STEPS : YEAR_STEPS;
  const thresholds = period === "jour" ? "0 à 1 %, 1 à 3 %, 3 à 5 %, plus de 5 %" : "0 à 5 %, 5 à 15 %, 15 à 30 %, plus de 30 %";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border p-1" role="group" aria-label="Période de variation">
          {(
            [
              ["jour", "Dernière séance"],
              ["annee", "Depuis le 1er janvier"],
            ] as const
          )
            .filter(([k]) => k === "jour" || hasYtd)
            .map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={period === k}
                onClick={() => setPeriod(k)}
                className={cn("rounded-md px-3 py-1.5 text-xs font-medium transition-colors", period === k ? "bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground")}
              >
                {label}
              </button>
            ))}
        </div>
        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <span className="mr-1">Baisse</span>
          {[...steps].reverse().map((st) => (
            <span key={`n${st.mix}`} className="h-3 w-5 rounded-sm" style={{ background: `color-mix(in oklab, var(--negative) ${st.mix}%, var(--card))` }} aria-hidden />
          ))}
          <span className="h-3 w-5 rounded-sm bg-muted" aria-hidden />
          {steps.map((st) => (
            <span key={`p${st.mix}`} className="h-3 w-5 rounded-sm" style={{ background: `color-mix(in oklab, var(--positive) ${st.mix}%, var(--card))` }} aria-hidden />
          ))}
          <span className="ml-1">Hausse</span>
        </div>
      </div>

      <div className="space-y-4">
        {sectors.map(([sector, items]) => (
          <section key={sector} aria-label={sector}>
            <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
              {sector} <span className="font-normal">({items.length})</span>
            </h3>
            <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-7 xl:grid-cols-8">
              {[...items]
                .sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity))
                .map((q) => {
                  const v = value(q);
                  return (
                    <li key={q.symbol}>
                      <Link
                        href={`/marche/${q.symbol}`}
                        title={`${q.companyName} : ${v != null ? formatPct(v, { signed: true }) : "variation non publiée"}${q.suspended ? " (cotation suspendue)" : ""}`}
                        className="flex h-16 flex-col items-center justify-center rounded-md px-1 text-center outline-none hover:ring-2 hover:ring-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50"
                        style={tileStyle(v, period)}
                      >
                        <span className="text-xs font-semibold text-foreground">{q.symbol}</span>
                        <span className="tabular text-[11px] text-foreground">{v != null ? formatPct(v, { signed: true }) : "—"}</span>
                        {q.suspended && <span className="text-[10px] text-muted-foreground">suspendue</span>}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Couleurs par paliers de variation : {thresholds}. Gris : inchangée ou variation non publiée. Chaque case représente une société ; touchez-la pour ouvrir sa fiche.
      </p>
    </div>
  );
}
