"use client";

import { useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { dividendGoal, formatDuration, MAX_MONTHS } from "@/lib/tools/dividend-goal";
import { sharesForIncome, toFieldValue, type ToolStock } from "@/lib/tools/real-stock";
import { FormulaNote, NumberField, parseNumber, ResultLine } from "./number-field";
import { RealStockFigures } from "./real-stock-figures";

export function DividendGoalCalculator({ marketNetYield, stocks }: { marketNetYield: { value: number; date: string } | null; stocks: ToolStock[] }) {
  const [stock, setStock] = useState<ToolStock | null>(null);
  const [income, setIncome] = useState("3 600 000");
  const [yieldPct, setYieldPct] = useState("7");
  const [initial, setInitial] = useState("1 000 000");
  const [monthly, setMonthly] = useState("100 000");
  const [horizon, setHorizon] = useState("");

  const v = { income: parseNumber(income), yieldPct: parseNumber(yieldPct), initial: parseNumber(initial), monthly: parseNumber(monthly), horizon: horizon.trim() ? parseNumber(horizon) : null };
  const errors = {
    income: !(v.income > 0) ? "Montant positif attendu." : undefined,
    yieldPct: !(v.yieldPct > 0 && v.yieldPct <= 30) ? "Rendement entre 0 et 30 %." : undefined,
    initial: !(v.initial >= 0) ? "Montant positif ou nul attendu." : undefined,
    monthly: !(v.monthly >= 0) ? "Montant positif ou nul attendu." : undefined,
    horizon: v.horizon != null && !(Number.isInteger(v.horizon) && v.horizon >= 1 && v.horizon <= 60) ? "Nombre entier d'années, de 1 à 60." : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);
  const sharesNeeded = stock && v.income > 0 ? sharesForIncome(v.income, stock.lastDividendNet) : null;
  const r = valid ? dividendGoal({ annualIncome: v.income, netYieldPct: v.yieldPct, initial: v.initial, monthly: v.monthly, horizonYears: v.horizon }) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <SectionCard title="Votre objectif" className="lg:self-start">
        <div className="space-y-4">
          <NumberField id="vd-revenu" label="Revenu annuel visé" unit="FCFA / an" value={income} onChange={setIncome} error={errors.income} hint="Montant net que vous souhaitez recevoir chaque année." />
          <NumberField
            id="vd-rendement"
            label="Rendement net attendu"
            unit="% / an"
            value={yieldPct}
            onChange={setYieldPct}
            error={errors.yieldPct}
            hint={
              marketNetYield
                ? `Repère : rendement net moyen du marché publié par la BRVM le ${formatDate(marketNetYield.date)} : ${formatPct(marketNetYield.value)}. Un dividende n'est jamais garanti.`
                : "Dividendes nets d'impôt rapportés au prix payé. Un dividende n'est jamais garanti."
            }
          />
          <RealStockFigures
            id="vd-action"
            stocks={stocks}
            onSelect={setStock}
            uses={{ yield: { field: "Rendement net attendu", apply: (s) => s.netYield != null && setYieldPct(toFieldValue(s.netYield)) } }}
            note="Le rendement net rapporte le dernier dividende net au dernier cours."
          />
          <NumberField id="vd-depart" label="Capital de départ" unit="FCFA" value={initial} onChange={setInitial} error={errors.initial} />
          <NumberField id="vd-mensuel" label="Versement chaque mois" unit="FCFA" value={monthly} onChange={setMonthly} error={errors.monthly} />
          <NumberField id="vd-horizon" label="En combien d'années voulez-vous y arriver ?" unit="ans" value={horizon} onChange={setHorizon} error={errors.horizon} optional decimal={false} />
        </div>
      </SectionCard>

      <div className="space-y-6">
        {r ? (
          <>
            <SectionCard title="Résultat">
              <dl className="divide-y">
                <ResultLine label="Capital à réunir" value={formatFCFA(r.capitalNeeded)} strong />
                <ResultLine label="Soit un revenu mensuel de" value={formatFCFA(r.monthlyIncome)} />
                <ResultLine label="Votre capital de départ rapporte déjà" value={`${formatFCFA(r.currentIncome)} / an`} />
                <ResultLine
                  label="Temps nécessaire avec votre versement actuel"
                  value={r.monthsToGoal === 0 ? "Objectif déjà atteint" : r.monthsToGoal != null ? formatDuration(r.monthsToGoal) : `Plus de ${MAX_MONTHS / 12} ans`}
                  strong
                />
                {r.monthlyForHorizon != null && (
                  <ResultLine
                    label={`Versement mensuel nécessaire pour y arriver en ${v.horizon} an${(v.horizon ?? 0) > 1 ? "s" : ""}`}
                    value={r.monthlyForHorizon === 0 ? "Aucun : le capital de départ suffit" : formatFCFA(r.monthlyForHorizon)}
                    strong
                  />
                )}
                {r.valueAtHorizon != null && <ResultLine label={`Capital atteint dans ${v.horizon} ans avec votre versement actuel`} value={formatFCFA(r.valueAtHorizon)} />}
              </dl>
              {stock && sharesNeeded != null && (
                <div className="mt-4 rounded-lg bg-muted/40 p-3 text-sm">
                  <p>
                    <strong>Repère avec {stock.companyName} ({stock.symbol})</strong> : au dernier dividende net de {formatFCFA(stock.lastDividendNet, { decimals: 2 })} par action, il faudrait{" "}
                    <strong className="tabular">{formatNumber(sharesNeeded)} actions</strong> pour recevoir {formatFCFA(v.income)} par an
                    {stock.close != null && (
                      <>
                        , soit <strong className="tabular">{formatFCFA(sharesNeeded * stock.close)}</strong> au dernier cours ({formatFCFA(stock.close)})
                      </>
                    )}
                    .
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Simple calcul sur des chiffres passés du BOC, pas un conseil : un dividende peut baisser ou être supprimé, et faire reposer tout son revenu sur une seule société concentre le risque.
                  </p>
                </div>
              )}
            </SectionCard>
            {r.monthsToGoal == null && (
              <p className="rounded-xl border border-gold/40 bg-gold-soft p-4 text-sm">
                Avec ces chiffres, l&apos;objectif n&apos;est pas atteignable en moins de {MAX_MONTHS / 12} ans. Augmentez le versement mensuel ou revoyez le revenu visé.
              </p>
            )}
          </>
        ) : (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Corrigez les champs signalés pour voir le résultat.</p>
        )}

        <FormulaNote>
          <p>
            <strong>Capital à réunir = revenu annuel visé ÷ rendement net.</strong> Exemple : 3 600 000 FCFA par an à 7 % demandent 51 428 571 FCFA.
          </p>
          <p>
            Pour le temps nécessaire, les dividendes sont supposés réinvestis au même rendement et les cours stables (aucune plus-value comptée, hypothèse prudente).
            Les versements ont lieu en fin de mois, au taux mensuel équivalent (1 + r)^(1/12) − 1.
          </p>
          <p>Le rendement net s&apos;entend après impôt sur les dividendes (IRVM) et frais de garde. Il varie d&apos;une société et d&apos;une année à l&apos;autre.</p>
        </FormulaNote>
      </div>
    </div>
  );
}
