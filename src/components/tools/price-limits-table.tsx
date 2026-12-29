"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { Input } from "@/components/ui/input";
import { formatDate, formatNumber } from "@/lib/format";
import { DAILY_LIMIT_PCT, priceLimits, type PriceLimits, type ReferenceAdjustment } from "@/lib/tools/price-limits";
import { NumberField, parseNumber } from "./number-field";

export interface PriceLimitRow {
  symbol: string;
  companyName: string;
  sector: string;
  suspended: boolean;
  limits: PriceLimits | null;
  /** Détachement de dividende ou fractionnement prévu dans les 7 jours (cours de référence ajusté ce jour-là) */
  adjustment?: ReferenceAdjustment | null;
}

const adjustmentLabel = (a: ReferenceAdjustment) => (a.kind === "fractionnement" ? "fractionnement" : "détachement du dividende");

const LIMIT_LABEL = DAILY_LIMIT_PCT.toLocaleString("fr-FR");

function Bound({ value, exact }: { value: number | null; exact: number }) {
  return <>{value != null ? formatNumber(value) : formatNumber(exact, 2)}</>;
}

export function PriceLimitsTable({ rows }: { rows: PriceLimitRow[] }) {
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => r.symbol.toLowerCase().includes(q) || r.companyName.toLowerCase().includes(q)) : rows;
  }, [rows, query]);
  const customValue = parseNumber(custom);
  const customLimits = custom.trim() && customValue > 0 ? priceLimits(customValue) : null;

  return (
    <div className="space-y-6">
      <SectionCard title="Pour un autre cours de référence">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:items-end">
          <NumberField id="fc-reference" label="Cours de référence" unit="FCFA" value={custom} onChange={setCustom} error={custom.trim() && !(customValue > 0) ? "Cours positif attendu." : undefined} />
          {customLimits && (
            <p className="text-sm sm:pb-2.5">
              Entre <strong className="tabular text-negative"><Bound value={customLimits.low} exact={customLimits.lowExact} /> FCFA</strong> et{" "}
              <strong className="tabular text-positive"><Bound value={customLimits.high} exact={customLimits.highExact} /> FCFA</strong>
              {customLimits.tick == null && <span className="text-muted-foreground"> (bornes exactes, pas de cotation non vérifié pour ce niveau de cours)</span>}
            </p>
          )}
        </div>
      </SectionCard>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une société ou un symbole" aria-label="Rechercher une société" className="h-10 pl-9" />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">Société</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Référence</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Minimum (−{LIMIT_LABEL} %)</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Maximum (+{LIMIT_LABEL} %)</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((r) => (
              <tr key={r.symbol}>
                <td className="px-4 py-2.5">
                  <Link href={`/marche/${r.symbol}`} className="font-medium hover:underline">
                    {r.symbol}
                  </Link>
                  <span className="block max-w-[11rem] truncate text-xs text-muted-foreground sm:max-w-none">{r.companyName}</span>
                </td>
                {r.suspended || !r.limits || r.adjustment?.nextSession ? (
                  <td colSpan={3} className="px-4 py-2.5 text-right text-xs text-muted-foreground">
                    {r.suspended
                      ? "Cotation suspendue par la BRVM"
                      : r.adjustment?.nextSession
                        ? `Cours de référence ajusté par la BRVM (${adjustmentLabel(r.adjustment)} le ${formatDate(r.adjustment.date)})`
                        : "Cours non disponible"}
                  </td>
                ) : (
                  <>
                    <td className="tabular px-3 py-2.5 text-right">{formatNumber(r.limits.reference)}</td>
                    <td className="tabular px-3 py-2.5 text-right text-negative">
                      <Bound value={r.limits.low} exact={r.limits.lowExact} />
                    </td>
                    <td className="tabular px-4 py-2.5 text-right text-positive">
                      <Bound value={r.limits.high} exact={r.limits.highExact} />
                      {r.adjustment && (
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          {adjustmentLabel(r.adjustment)} le {formatDate(r.adjustment.date)} : fourchette ajustée ce jour-là
                        </span>
                      )}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  Aucune société ne correspond à votre recherche.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.limits && r.limits.tick == null) && (
        <p className="text-xs text-muted-foreground">
          Bornes avec décimales : pour les cours compris entre 100 et 1 000 FCFA, le pas de cotation n&apos;a pas pu être vérifié, les bornes exactes sont donc affichées sans
          arrondi.
        </p>
      )}
    </div>
  );
}
