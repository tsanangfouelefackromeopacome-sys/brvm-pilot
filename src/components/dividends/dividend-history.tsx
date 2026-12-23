"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface HistoryCell {
  /** Dividende par action retenu (net publié, sinon brut), exprimé par action actuelle */
  amount: number;
  kind: "net" | "brut";
  /** Montant publié et opération, quand un fractionnement est survenu depuis le versement */
  split?: { published: number; label: string };
  /** Rendement sur le dernier cours connu */
  yieldPct: number | null;
}

export interface HistoryRow {
  securityId: string;
  symbol: string;
  companyName: string;
  held: boolean;
  price: number | null;
  years: Record<number, HistoryCell | undefined>;
}

type Sort = "rendement" | "evolution" | "nom";

/** Premier montant ramené à l'action actuelle (fractionnement), pour l'exemple de la note. */
function findSplitExample(rows: HistoryRow[], years: number[]) {
  for (const r of rows)
    for (const y of [...years].reverse()) {
      const cell = r.years[y];
      if (cell?.split) return { symbol: r.symbol, cell };
    }
  return null;
}

/** Évolution du dernier exercice par rapport au précédent (en %). */
function growth(row: HistoryRow, years: number[]) {
  const [last, prev] = [row.years[years[years.length - 1]], row.years[years[years.length - 2]]];
  if (!last || !prev || prev.amount <= 0) return null;
  return Math.round(((last.amount - prev.amount) / prev.amount) * 1000) / 10;
}

/**
 * Historique des dividendes par société : un exercice par colonne (dividende par action et
 * rendement sur le dernier cours), pour comparer les sociétés et suivre leur régularité.
 */
export function DividendHistoryTable({ rows, years, priceDate }: { rows: HistoryRow[]; years: number[]; priceDate: string | null }) {
  const [q, setQ] = useState("");
  const [onlyHeld, setOnlyHeld] = useState(false);
  const [sort, setSort] = useState<Sort>("rendement");
  const lastYear = years[years.length - 1];

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = rows.filter((r) => (!onlyHeld || r.held) && (!s || r.symbol.toLowerCase().includes(s) || r.companyName.toLowerCase().includes(s)));
    const key = (r: HistoryRow) => (sort === "rendement" ? (r.years[lastYear]?.yieldPct ?? -1) : sort === "evolution" ? (growth(r, years) ?? -Infinity) : 0);
    return sort === "nom" ? list.sort((a, b) => a.symbol.localeCompare(b.symbol)) : list.sort((a, b) => key(b) - key(a));
  }, [rows, q, onlyHeld, sort, years, lastYear]);

  const splitExample = findSplitExample(rows, years);

  if (!rows.length) return <p className="py-8 text-center text-sm text-muted-foreground">Aucun dividende enregistré pour ces exercices.</p>;

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trier le tableau">
          {(
            [
              ["rendement", `Rendement ${lastYear}`],
              ["evolution", "Évolution"],
              ["nom", "Nom"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={sort === value}
              onClick={() => setSort(value)}
              className={cn("h-8 rounded-lg border px-2.5 text-xs", sort === value ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer (ex. SNTS)" aria-label="Filtrer l'historique" className="h-9 sm:w-48" />
          <button
            type="button"
            aria-pressed={onlyHeld}
            onClick={() => setOnlyHeld((v) => !v)}
            className={cn("h-9 shrink-0 rounded-lg border px-3 text-sm", onlyHeld ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted")}
          >
            Mes titres
          </button>
        </div>
      </div>
      <div className="relative -mx-1 mt-3 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="sticky left-0 bg-card px-1 py-2 text-left font-medium">Société</th>
              {years.map((y) => (
                <th key={y} colSpan={2} className="px-1 py-2 text-center font-medium">
                  Exercice {y}
                </th>
              ))}
              <th className="px-1 py-2 text-right font-medium">Évol.</th>
            </tr>
            <tr className="border-b text-[11px]">
              <th className="sticky left-0 bg-card px-1 pb-1.5" />
              {years.map((y) => (
                <th key={y} colSpan={2} className="px-1 pb-1.5 font-normal">
                  <span className="grid grid-cols-2">
                    <span className="text-right">Div.</span>
                    <span className="text-right">Rend.</span>
                  </span>
                </th>
              ))}
              <th className="px-1 pb-1.5" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) => {
              const g = growth(r, years);
              return (
                <tr key={r.securityId} className={cn(r.held && "bg-gold-soft/30")}>
                  <td className="sticky left-0 bg-card px-1 py-2">
                    <Link href={`/marche/${r.symbol}`} className="font-semibold hover:text-gold-text">
                      {r.symbol}
                    </Link>
                    {r.held && <span className="ml-1.5 rounded bg-gold-soft px-1 py-0.5 text-[10px] font-medium text-gold-text">Détenu</span>}
                    <span className="block max-w-[170px] truncate text-xs text-muted-foreground">{r.companyName}</span>
                  </td>
                  {years.map((y) => {
                    const c = r.years[y];
                    return (
                      <td key={y} colSpan={2} className="tabular px-1 py-2">
                        <span className="grid grid-cols-2 gap-1">
                          <span
                            className="text-right"
                            title={
                              c
                                ? c.split
                                  ? `${formatFCFA(c.split.published, { decimals: 2 })} ${c.kind} publiés par action avant le fractionnement (${c.split.label}), soit ${formatFCFA(c.amount, { decimals: 2 })} par action actuelle`
                                  : `${formatFCFA(c.amount, { decimals: 2 })} ${c.kind} par action`
                                : undefined
                            }
                          >
                            {c ? formatNumber(c.amount, c.amount < 10 ? 2 : 0) : "–"}
                            {c?.kind === "brut" && <sup className="text-[9px] text-muted-foreground">b</sup>}
                            {c?.split && <sup className="text-[9px] text-gold-text">f</sup>}
                          </span>
                          <span className={cn("text-right", c?.yieldPct != null && "text-positive")}>{c?.yieldPct != null ? formatPct(c.yieldPct) : "–"}</span>
                        </span>
                      </td>
                    );
                  })}
                  <td className={cn("tabular px-1 py-2 text-right text-xs", g == null ? "text-muted-foreground" : g >= 0 ? "text-positive" : "text-negative")}>
                    {g == null ? "–" : `${g > 0 ? "+" : ""}${formatPct(g)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Div. = dividende net par action en FCFA, tel que publié par la BRVM (<sup>b</sup> = brut, quand le net n&apos;est pas publié). Rend. = dividende ÷ dernier cours connu
        {priceDate ? ` (séance du ${priceDate.split("-").reverse().join("/")})` : ""} × 100, pour comparer les sociétés entre elles. Évol. = variation du dernier dividende par rapport à
        l&apos;exercice précédent. Les dividendes passés ne garantissent pas les dividendes futurs.
        {splitExample && (
          <>
            {" "}
            <sup className="text-gold-text">f</sup> = montant ramené à l&apos;action actuelle après un fractionnement (ex. {splitExample.symbol} : {formatFCFA(splitExample.cell.split!.published, { decimals: 0 })} versés avant le fractionnement{" "}
            {splitExample.cell.split!.label} = {formatFCFA(splitExample.cell.amount, { decimals: splitExample.cell.amount < 10 ? 2 : 0 })} par action actuelle).
          </>
        )}
      </p>
    </div>
  );
}
