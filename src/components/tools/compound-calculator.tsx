"use client";

import { useMemo, useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { formatFCFA, formatNumber } from "@/lib/format";
import { compoundSchedule, doublingYears } from "@/lib/tools/compound";
import { toFieldValue, type ToolStock } from "@/lib/tools/real-stock";
import { FormulaNote, NumberField, parseNumber, ResultLine } from "./number-field";
import { RealStockFigures } from "./real-stock-figures";
import { ScrollRegion } from "@/components/ui/scroll-region";

export function CompoundCalculator({ stocks }: { stocks: ToolStock[] }) {
  const [initial, setInitial] = useState("500 000");
  const [monthly, setMonthly] = useState("50 000");
  const [rate, setRate] = useState("8");
  const [years, setYears] = useState("15");

  const values = { initial: parseNumber(initial), monthly: parseNumber(monthly), rate: parseNumber(rate), years: parseNumber(years) };
  const errors = {
    initial: !(values.initial >= 0) ? "Montant positif ou nul attendu." : undefined,
    monthly: !(values.monthly >= 0) ? "Montant positif ou nul attendu." : undefined,
    rate: !(values.rate >= -50 && values.rate <= 50) ? "Taux entre −50 et 50 %." : undefined,
    years: !(Number.isInteger(values.years) && values.years >= 1 && values.years <= 60) ? "Nombre entier d'années, de 1 à 60." : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const result = useMemo(
    () => (valid ? compoundSchedule({ initial: values.initial, monthly: values.monthly, annualRatePct: values.rate, years: values.years }) : null),
    [valid, values.initial, values.monthly, values.rate, values.years],
  );
  const doubling = valid ? doublingYears(values.rate) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <SectionCard title="Vos hypothèses" className="lg:self-start">
        <div className="space-y-4">
          <NumberField id="ic-initial" label="Capital de départ" unit="FCFA" value={initial} onChange={setInitial} error={errors.initial} />
          <NumberField id="ic-mensuel" label="Versement chaque mois" unit="FCFA" value={monthly} onChange={setMonthly} error={errors.monthly} />
          <NumberField
            id="ic-taux"
            label="Rendement annuel moyen espéré"
            unit="% / an"
            value={rate}
            onChange={setRate}
            error={errors.rate}
            hint="Hypothèse personnelle : aucun rendement n'est garanti en bourse."
          />
          <RealStockFigures
            id="ic-action"
            stocks={stocks}
            uses={{ yield: { field: "Rendement annuel moyen espéré", apply: (s) => s.netYield != null && setRate(toFieldValue(s.netYield)) } }}
            note="Le rendement net ne compte que le dividende : le reprendre ici suppose les dividendes réinvestis chaque année et un cours stable, sans plus-value ni moins-value."
          />
          <NumberField id="ic-duree" label="Durée" unit="ans" value={years} onChange={setYears} error={errors.years} decimal={false} />
        </div>
      </SectionCard>

      <div className="space-y-6">
        {result ? (
          <>
            <SectionCard title={`Au bout de ${values.years} an${values.years > 1 ? "s" : ""}`}>
              <dl className="divide-y">
                <ResultLine label="Capital obtenu" value={formatFCFA(result.finalValue)} strong />
                <ResultLine label="Sommes versées (départ + versements)" value={formatFCFA(result.contributed)} />
                <ResultLine label="Gains produits" value={formatFCFA(result.gains)} tone={result.gains >= 0 ? "positive" : "negative"} />
                {doubling != null && <ResultLine label="Temps pour doubler un capital à ce taux" value={`${formatNumber(doubling, 2)} ans`} />}
              </dl>
              {result.contributed > 0 && result.finalValue > 0 && (
                <div className="mt-4">
                  <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="bg-chart-2" style={{ width: `${Math.min(100, (result.contributed / Math.max(result.finalValue, result.contributed)) * 100)}%` }} />
                    <div className="bg-gold" style={{ width: `${Math.max(0, (result.gains / Math.max(result.finalValue, result.contributed)) * 100)}%` }} />
                  </div>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-chart-2" aria-hidden /> Sommes versées
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-gold" aria-hidden /> Gains
                    </span>
                  </p>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Année par année" contentClassName="p-0">
              <ScrollRegion label="Année par année, tableau défilant" className="max-h-[420px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 border-b bg-card text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2 text-left font-medium">Année</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Versé</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Gains</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Capital</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {result.rows.map((r) => (
                      <tr key={r.year}>
                        <td className="px-4 py-2">{r.year}</td>
                        <td className="tabular px-3 py-2 text-right">{formatNumber(r.contributed)}</td>
                        <td className="tabular px-3 py-2 text-right">{formatNumber(r.gains)}</td>
                        <td className="tabular px-4 py-2 text-right font-medium">{formatNumber(r.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollRegion>
            </SectionCard>
          </>
        ) : (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Corrigez les champs signalés pour voir le résultat.</p>
        )}

        <FormulaNote>
          <p>
            Le rendement annuel <strong>r</strong> est converti en taux mensuel équivalent <strong>i = (1 + r)^(1/12) − 1</strong> : un capital placé un an croît
            ainsi exactement de r.
          </p>
          <p>
            Les versements sont faits en fin de mois. Capital après n mois : <strong>K₀ × (1 + i)ⁿ + V × ((1 + i)ⁿ − 1) ÷ i</strong>.
          </p>
          <p>Le temps de doublement est calculé exactement : ln 2 ÷ ln(1 + r). Les frais, impôts et l&apos;inflation ne sont pas déduits.</p>
        </FormulaNote>
      </div>
    </div>
  );
}
