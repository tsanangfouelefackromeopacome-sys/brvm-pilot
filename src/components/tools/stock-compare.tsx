"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChartLoading } from "@/components/charts/chart-loading";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { ScrollRegion } from "@/components/ui/scroll-region";
import {
  formatCompactFCFA,
  formatDate,
  formatFCFA,
  formatNumber,
  formatPct,
  trendClass,
} from "@/lib/format";
import { base100, type Liquidity } from "@/lib/market/compare";
import {
  availablePeriods,
  CHART_PERIODS,
  shiftDays,
  type ChartPeriodKey,
  type YearStats,
} from "@/lib/market/history";
import { cn } from "@/lib/utils";
import { COMPARE_COLORS, COMPARE_DASH } from "./compare-colors";

const ComparePlot = dynamic(
  () => import("./stock-compare-plot").then((m) => m.ComparePlot),
  { ssr: false, loading: ChartLoading },
);

export interface CompareStock {
  symbol: string;
  companyName: string;
  sector: string;
  priceDate: string | null;
  close: number | null;
  changePct: number | null;
  ytdChangePct: number | null;
  per: number | null;
  netYield: number | null;
  lastDividendNet: number | null;
  lastDividendDate: string | null;
  dividendIsOld: boolean;
  suspended: boolean;
  year: YearStats | null;
  liquidity: Liquidity | null;
  history: { date: string; close: number }[];
}

function Signed({ value }: { value: number | null }) {
  return (
    <span className={cn("tabular", trendClass(value))}>
      {formatPct(value, { signed: true })}
    </span>
  );
}

/**
 * Comparaison de 2 ou 3 actions côte à côte : chiffres du Bulletin Officiel de la Cote, évolution
 * du cours en base 100 et liquidité récente. Aucun classement ni « meilleure » action.
 */
export function StockCompare({
  options,
  stocks,
  max,
  isDemo,
}: {
  options: { symbol: string; companyName: string }[];
  stocks: CompareStock[];
  max: number;
  isDemo: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const selected = stocks.map((s) => s.symbol);
  const slots = Array.from({ length: max }, (_, i) => selected[i] ?? "");

  const choose = (index: number, symbol: string) => {
    const next = [...slots];
    next[index] = symbol;
    const list = [...new Set(next.filter(Boolean))];
    startTransition(() =>
      router.replace(
        list.length ? `${pathname}?titres=${list.join(",")}` : pathname,
        { scroll: false },
      ),
    );
  };

  // Calculs légers (3 séries de 2 ans au plus) : le compilateur React les mémorise
  const merged = [
    ...new Set(stocks.flatMap((s) => s.history.map((p) => p.date))),
  ]
    .sort()
    .map((date) => ({ date }));
  const periods = availablePeriods(merged);
  const [chosenPeriod, setPeriod] = useState<ChartPeriodKey>("1A");
  const period = periods.includes(chosenPeriod)
    ? chosenPeriod
    : (periods[periods.length - 1] ?? "1M");
  const lastDate = merged[merged.length - 1]?.date;
  const { rows, start } =
    lastDate && stocks.length >= 2
      ? base100(
          stocks.map((s) => ({ symbol: s.symbol, points: s.history })),
          shiftDays(
            lastDate,
            // 1 an : 365 jours, comme la ligne « Sur 1 an » du tableau
            period === "1A"
              ? -365
              : -CHART_PERIODS.find((p) => p.key === period)!.days,
          ),
        )
      : { rows: [], start: null };
  const lastRow = rows[rows.length - 1];

  const lines: {
    label: React.ReactNode;
    hint?: string;
    cell: (s: CompareStock) => React.ReactNode;
  }[] = [
    {
      label: "Dernier cours",
      cell: (s) => (
        <>
          <span className="tabular font-medium">{formatFCFA(s.close)}</span>
          <span className="block text-[11px] text-muted-foreground">
            {s.priceDate ? `clôture du ${formatDate(s.priceDate)}` : "—"}
          </span>
          {s.suspended && (
            <span className="block text-[11px] text-negative">
              Cotation suspendue
            </span>
          )}
        </>
      ),
    },
    {
      label: "Variation de la séance",
      cell: (s) => <Signed value={s.changePct} />,
    },
    {
      label: "Depuis le 1er janvier",
      hint: "Variation publiée dans le Bulletin Officiel de la Cote.",
      cell: (s) => <Signed value={s.ytdChangePct} />,
    },
    {
      label: "Sur 1 an",
      hint: "Dernière clôture comparée à celle d'il y a un an, en actions d'aujourd'hui (fractionnements compris). Dividendes non compris.",
      cell: (s) =>
        s.year?.changePct != null ? (
          <Signed value={s.year.changePct} />
        ) : (
          <span className="text-xs text-muted-foreground">
            Historique de moins d&apos;un an
          </span>
        ),
    },
    {
      label: "Plus haut / plus bas sur 1 an",
      hint: "D'après les cours de clôture (les plus hauts et plus bas de séance ne sont pas publiés).",
      cell: (s) =>
        s.year ? (
          <>
            <span className="tabular">
              {formatNumber(s.year.high)} / {formatNumber(s.year.low)}
            </span>
            {!s.year.full && (
              <span className="block text-[11px] text-muted-foreground">
                depuis le {formatDate(s.year.from)}
              </span>
            )}
          </>
        ) : (
          "—"
        ),
    },
    {
      label: "PER",
      hint: "Cours ÷ bénéfice net par action, publié dans le Bulletin Officiel de la Cote.",
      cell: (s) => (
        <span className="tabular">
          {s.per != null ? formatNumber(s.per, 2) : "—"}
        </span>
      ),
    },
    {
      label: "Rendement net",
      hint: "Dernier dividende net ÷ cours, publié dans le Bulletin Officiel de la Cote. Un dividende passé ne garantit pas les suivants.",
      cell: (s) => (
        <>
          <span className="tabular">{formatPct(s.netYield)}</span>
          {s.dividendIsOld && s.netYield != null && (
            <span className="block text-[11px] text-muted-foreground">
              dernier dividende de plus de 18 mois
            </span>
          )}
        </>
      ),
    },
    {
      label: "Dernier dividende net",
      cell: (s) => (
        <>
          <span className="tabular">
            {s.lastDividendNet != null
              ? formatFCFA(s.lastDividendNet, { decimals: 2 })
              : "—"}
          </span>
          {s.lastDividendDate && (
            <span className="block text-[11px] text-muted-foreground">
              payé le {formatDate(s.lastDividendDate)}
            </span>
          )}
        </>
      ),
    },
    {
      label: "Valeur échangée moyenne",
      hint: "Moyenne par séance sur les 20 dernières séances, séances sans échange comprises. Une action peu échangée peut être difficile à acheter ou à vendre rapidement.",
      cell: (s) =>
        s.liquidity ? (
          <>
            <span className="tabular">
              {formatCompactFCFA(s.liquidity.averageValue)}
            </span>
            <span className="block text-[11px] text-muted-foreground">
              échangée {s.liquidity.tradedSessions} séance
              {s.liquidity.tradedSessions > 1 ? "s" : ""} sur{" "}
              {s.liquidity.sessions}
            </span>
          </>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <SectionCard
        title="Actions à comparer"
        description={`Choisissez de 2 à ${max} actions.`}
      >
        <div className="grid gap-4 sm:grid-cols-3" aria-busy={pending}>
          {slots.map((value, i) => (
            <Field
              key={i}
              id={`comparer-${i}`}
              label={`Action ${i + 1}`}
              optional={i >= 2}
            >
              <NativeSelect
                id={`comparer-${i}`}
                value={value}
                onChange={(e) => choose(i, e.target.value)}
                disabled={pending}
              >
                <option value="">
                  {i >= 2 ? "Aucune" : "Choisir une action"}
                </option>
                {options.map((o) => (
                  <option
                    key={o.symbol}
                    value={o.symbol}
                    disabled={slots.includes(o.symbol) && o.symbol !== value}
                  >
                    {o.companyName} ({o.symbol})
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ))}
        </div>
        {pending && (
          <p className="mt-3 text-xs text-muted-foreground">
            Chargement des chiffres…
          </p>
        )}
      </SectionCard>

      {stocks.length > 0 && (
        <SectionCard
          title="Chiffres clés"
          description={
            isDemo
              ? "Chiffres de démonstration (fictifs)"
              : "Source : BRVM, Bulletin Officiel de la Cote"
          }
        >
          <ScrollRegion
            label="Comparaison des actions, tableau défilant"
            className="-mx-1 overflow-x-auto"
          >
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th
                    scope="col"
                    className="w-44 px-1 py-2 text-xs font-medium text-muted-foreground"
                  >
                    <span className="sr-only">Indicateur</span>
                  </th>
                  {stocks.map((s, i) => (
                    <th
                      key={s.symbol}
                      scope="col"
                      className="px-2 py-2 text-right align-bottom font-medium"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <svg
                          width="16"
                          height="6"
                          aria-hidden
                          className="shrink-0"
                        >
                          <line
                            x1="0"
                            y1="3"
                            x2="16"
                            y2="3"
                            stroke={COMPARE_COLORS[i]}
                            strokeWidth="2"
                            strokeDasharray={COMPARE_DASH[i]}
                          />
                        </svg>
                        <Link
                          href={`/marche/${s.symbol}`}
                          className="hover:underline"
                        >
                          {s.symbol}
                        </Link>
                      </span>
                      <span className="block truncate text-xs font-normal text-muted-foreground">
                        {s.companyName}
                      </span>
                      <span className="block text-[11px] font-normal text-muted-foreground">
                        {s.sector}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {lines.map((line, k) => (
                  <tr key={k}>
                    <th
                      scope="row"
                      className="px-1 py-2.5 text-left font-normal text-muted-foreground"
                    >
                      <span className="inline-flex items-center gap-1">
                        {line.label}
                        {line.hint && (
                          <InfoHint
                            label={`Explication : ${line.label}`}
                            text={line.hint}
                          />
                        )}
                      </span>
                    </th>
                    {stocks.map((s) => (
                      <td key={s.symbol} className="px-2 py-2.5 text-right">
                        {line.cell(s)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>
          <p className="mt-3 text-xs text-muted-foreground">
            Aucun classement : ces chiffres aident à comparer des sociétés, ils
            ne disent pas laquelle acheter ou vendre. Une société se juge aussi
            sur son activité, ses comptes et ses perspectives.
          </p>
        </SectionCard>
      )}

      {stocks.length >= 2 && (
        <SectionCard
          title="Évolution du cours en base 100"
          description={
            start ? `100 = cours de clôture du ${formatDate(start)}` : undefined
          }
        >
          {periods.length > 1 && (
            <div
              className="mb-3 flex justify-end gap-1"
              role="group"
              aria-label="Période"
            >
              {CHART_PERIODS.filter((p) => periods.includes(p.key)).map((p) => (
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
          {rows.length > 1 ? (
            <>
              <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {stocks.map((s, i) => {
                  const value = lastRow ? Number(lastRow[s.symbol]) : null;
                  return (
                    <li key={s.symbol} className="flex items-center gap-1.5">
                      <svg
                        width="18"
                        height="6"
                        aria-hidden
                        className="shrink-0"
                      >
                        <line
                          x1="0"
                          y1="3"
                          x2="18"
                          y2="3"
                          stroke={COMPARE_COLORS[i]}
                          strokeWidth="2"
                          strokeDasharray={COMPARE_DASH[i]}
                        />
                      </svg>
                      <span className="font-medium">{s.symbol}</span>
                      {value != null && (
                        <Signed value={Math.round((value - 100) * 100) / 100} />
                      )}
                    </li>
                  );
                })}
              </ul>
              <div
                className="h-72"
                role="img"
                aria-label={`Évolution en base 100 depuis le ${formatDate(start)} : ${stocks.map((s) => `${s.symbol} ${formatNumber(Number(lastRow?.[s.symbol]), 2)}`).join(", ")}`}
              >
                <ComparePlot
                  rows={rows}
                  symbols={stocks.map((s) => s.symbol)}
                />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Évolution du cours seul, hors dividendes, en actions
                d&apos;aujourd&apos;hui (cours d&apos;avant un fractionnement
                ramenés à l&apos;action actuelle). Une action non échangée garde
                son dernier cours, comme dans le Bulletin Officiel de la Cote.
              </p>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pas assez de séances communes pour comparer ces actions.
            </p>
          )}
        </SectionCard>
      )}
    </div>
  );
}
