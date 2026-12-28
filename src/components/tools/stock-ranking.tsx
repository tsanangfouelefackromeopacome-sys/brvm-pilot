"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { formatCompactFCFA, formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface RankQuote {
  symbol: string;
  companyName: string;
  sector: string;
  priceDate: string | null;
  close: number | null;
  changePct: number | null;
  ytdChangePct: number | null;
  /** Variation sur un an, fractionnements compris (null si l'historique est trop court) */
  yearChangePct?: number | null;
  per: number | null;
  netYield: number | null;
  lastDividendNet: number | null;
  lastDividendDate: string | null;
  tradedValue: number | null;
  suspended: boolean;
}

interface Criterion {
  key: string;
  label: string;
  column: string;
  dir: "asc" | "desc";
  value: (q: RankQuote) => number | null;
  format: (v: number) => string;
  note?: string;
}

const CRITERIA: Criterion[] = [
  {
    key: "rendement",
    label: "Rendement net le plus élevé",
    column: "Rendement net",
    dir: "desc",
    value: (q) => q.netYield,
    format: (v) => formatPct(v),
    note: "Rendement net = dernier dividende net versé ÷ cours. Il repose sur le dividende passé : le prochain peut être différent, voire nul.",
  },
  {
    key: "per",
    label: "PER le plus bas",
    column: "PER",
    dir: "asc",
    value: (q) => (q.per != null && q.per > 0 ? q.per : null),
    format: (v) => formatNumber(v, 2),
    note: "PER = cours ÷ bénéfice par action. Un PER bas n'est pas forcément une bonne affaire : il peut refléter des bénéfices en baisse ou exceptionnels. Un PER très élevé signale souvent un bénéfice très faible.",
  },
  { key: "annee_hausse", label: "Plus forte hausse depuis le 1er janvier", column: "Depuis janv.", dir: "desc", value: (q) => q.ytdChangePct, format: (v) => formatPct(v, { signed: true }) },
  { key: "annee_baisse", label: "Plus forte baisse depuis le 1er janvier", column: "Depuis janv.", dir: "asc", value: (q) => q.ytdChangePct, format: (v) => formatPct(v, { signed: true }) },
  {
    key: "an_hausse",
    label: "Plus forte hausse sur 1 an",
    column: "Sur 1 an",
    dir: "desc",
    value: (q) => q.yearChangePct ?? null,
    format: (v) => formatPct(v, { signed: true }),
  },
  {
    key: "an_baisse",
    label: "Plus forte baisse sur 1 an",
    column: "Sur 1 an",
    dir: "asc",
    value: (q) => q.yearChangePct ?? null,
    format: (v) => formatPct(v, { signed: true }),
  },
  { key: "jour_hausse", label: "Plus forte hausse de la séance", column: "Variation", dir: "desc", value: (q) => q.changePct, format: (v) => formatPct(v, { signed: true }) },
  { key: "jour_baisse", label: "Plus forte baisse de la séance", column: "Variation", dir: "asc", value: (q) => q.changePct, format: (v) => formatPct(v, { signed: true }) },
  {
    key: "valeur",
    label: "Valeur échangée la plus forte",
    column: "Valeur échangée",
    dir: "desc",
    value: (q) => q.tradedValue,
    format: (v) => formatCompactFCFA(v),
    note: "Montant total des titres échangés lors de la séance : un indicateur de liquidité.",
  },
];

/** Un dividende versé il y a plus de 18 mois rend le rendement affiché peu représentatif. */
function isOldDividend(q: RankQuote) {
  if (!q.lastDividendDate || !q.priceDate) return false;
  const months = (Date.parse(q.priceDate) - Date.parse(q.lastDividendDate)) / (30.44 * 86_400_000);
  return months > 18;
}

/**
 * `provisional` : cours provisoires de brvm.org, le PER et la variation depuis janvier arrivent avec le BOC.
 * `yearFrom` : séance de référence de la variation sur un an ; sans elle, ces critères ne sont pas proposés.
 */
export function StockRanking({ quotes, provisional = false, yearFrom = null }: { quotes: RankQuote[]; provisional?: boolean; yearFrom?: string | null }) {
  const [key, setKey] = useState("rendement");
  const [sector, setSector] = useState("");
  const criteria = useMemo(() => CRITERIA.filter((c) => yearFrom || !c.key.startsWith("an_")), [yearFrom]);
  const criterion = criteria.find((c) => c.key === key) ?? criteria[0];
  const sectors = useMemo(() => [...new Set(quotes.map((q) => q.sector))].sort((a, b) => a.localeCompare(b, "fr")), [quotes]);

  const { ranked, missing } = useMemo(() => {
    const pool = quotes.filter((q) => !sector || q.sector === sector);
    const withValue = pool.filter((q) => criterion.value(q) != null);
    const dir = criterion.dir === "asc" ? 1 : -1;
    withValue.sort((a, b) => (criterion.value(a)! - criterion.value(b)!) * dir || a.symbol.localeCompare(b.symbol));
    return { ranked: withValue, missing: pool.length - withValue.length };
  }, [quotes, sector, criterion]);

  const isVariation = key.startsWith("jour") || key.startsWith("annee") || key.startsWith("an_");
  const yearNote = key.startsWith("an_") && yearFrom
    ? `Évolution du cours de clôture depuis la séance du ${formatDate(yearFrom)}, d'après les Bulletins Officiels de la Cote. Les fractionnements sont pris en compte ; les dividendes et droits de souscription détachés ne le sont pas, comme dans la variation « depuis janvier » publiée par la BRVM.`
    : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="cl-critere" label="Classer selon">
          <NativeSelect id="cl-critere" value={key} onChange={(e) => setKey(e.target.value)}>
            {criteria.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="cl-secteur" label="Secteur">
          <NativeSelect id="cl-secteur" value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Tous les secteurs</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {(criterion.note ?? yearNote) && <p className="text-xs text-muted-foreground">{criterion.note ?? yearNote}</p>}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5 text-right font-medium">
                <span className="sr-only">Rang</span>#
              </th>
              <th scope="col" className="px-3 py-2.5 text-left font-medium">Société</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">{criterion.column}</th>
              <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Cours</th>
              {key === "rendement" && <th scope="col" className="hidden px-4 py-2.5 text-right font-medium md:table-cell">Dernier dividende net</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {ranked.map((q, i) => {
              const v = criterion.value(q)!;
              const old = key === "rendement" && isOldDividend(q);
              return (
                <tr key={q.symbol}>
                  <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/marche/${q.symbol}`} className="font-medium hover:underline">
                      {q.symbol}
                    </Link>
                    {q.suspended && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">Suspendue</span>}
                    <span className="block max-w-[12rem] truncate text-xs text-muted-foreground sm:max-w-none">{q.companyName}</span>
                  </td>
                  <td className={cn("tabular px-3 py-2.5 text-right font-medium", isVariation && (v > 0 ? "text-positive" : v < 0 ? "text-negative" : "text-muted-foreground"))}>
                    {criterion.format(v)}
                    {old && <span className="block text-[10px] font-normal text-gold-text">dividende de {q.lastDividendDate!.slice(0, 4)}</span>}
                  </td>
                  <td className="tabular hidden px-3 py-2.5 text-right sm:table-cell">{formatNumber(q.close)}</td>
                  {key === "rendement" && (
                    <td className="tabular hidden px-4 py-2.5 text-right md:table-cell">
                      {q.lastDividendNet != null ? formatFCFA(q.lastDividendNet, { decimals: 2 }) : "—"}
                      {q.lastDividendDate && <span className="block text-[11px] text-muted-foreground">payé le {formatDate(q.lastDividendDate)}</span>}
                    </td>
                  )}
                </tr>
              );
            })}
            {ranked.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Aucune donnée publiée pour ce critère.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {missing > 0 && (
        <p className="text-xs text-muted-foreground">
          {missing} société{missing > 1 ? "s" : ""} non classée{missing > 1 ? "s" : ""} :{" "}
          {provisional && (key === "per" || key.startsWith("annee"))
            ? "donnée pas encore disponible pour cette séance (cours provisoires), elle arrive avec le Bulletin Officiel de la Cote"
            : key.startsWith("an_")
              ? `pas de cours officiel il y a un an (cotation plus récente ou absence d'échange)`
              : `le Bulletin Officiel de la Cote ne publie pas cette donnée pour elle${missing > 1 ? "s" : ""}`}
          {key === "per" ? " (ou leur PER est négatif)" : ""}.
        </p>
      )}
    </div>
  );
}
