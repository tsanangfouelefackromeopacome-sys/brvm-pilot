"use client";

import { useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Input } from "@/components/ui/input";
import { formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { AMORTIZATION_LABEL, averageLife, bondSchedule, PERIODICITY_LABEL, validateBond, yieldToMaturity, type Amortization } from "@/lib/tools/bonds";
import { FormulaNote, NumberField, parseNumber, ResultLine } from "./number-field";
import { ScrollRegion } from "@/components/ui/scroll-region";

const money = (v: number) => formatNumber(v, Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2);

export function BondCalculator() {
  const [quantity, setQuantity] = useState("1");
  const [nominal, setNominal] = useState("10 000");
  const [rate, setRate] = useState("6,4");
  const [years, setYears] = useState("4");
  const [amortization, setAmortization] = useState<Amortization>("constant");
  const [deferral, setDeferral] = useState("1");
  const [periods, setPeriods] = useState("1");
  const [startDate, setStartDate] = useState("");
  const [tax, setTax] = useState("0");
  const [price, setPrice] = useState("");

  const input = {
    quantity: parseNumber(quantity),
    nominal: parseNumber(nominal),
    ratePct: parseNumber(rate),
    years: parseNumber(years),
    amortization,
    deferralYears: parseNumber(deferral),
    periodsPerYear: Number(periods),
    startDate: startDate || null,
    taxPct: tax.trim() ? parseNumber(tax) : 0,
  };
  const check = validateBond(input);
  const schedule = check.ok ? bondSchedule(input) : null;
  const pricePerTitle = price.trim() ? parseNumber(price) : null;
  const ytm = schedule && pricePerTitle != null && pricePerTitle > 0 ? yieldToMaturity(schedule, input.quantity, pricePerTitle, input.periodsPerYear) : null;
  const life = schedule ? averageLife(schedule, input.periodsPerYear) : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <SectionCard title="Caractéristiques de l'emprunt" className="xl:self-start" description="Elles figurent dans la note d'information de l'émission.">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="ob-quantite" label="Nombre de titres" value={quantity} onChange={setQuantity} decimal={false} />
            <NumberField id="ob-nominal" label="Valeur nominale" unit="FCFA" value={nominal} onChange={setNominal} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="ob-taux" label="Taux d'intérêt" unit="% / an" value={rate} onChange={setRate} />
            <NumberField id="ob-duree" label="Durée" unit="ans" value={years} onChange={setYears} decimal={false} />
          </div>
          <Field id="ob-amortissement" label="Mode de remboursement">
            <NativeSelect id="ob-amortissement" value={amortization} onChange={(e) => setAmortization(e.target.value as Amortization)}>
              {(Object.keys(AMORTIZATION_LABEL) as Amortization[]).map((k) => (
                <option key={k} value={k}>
                  {AMORTIZATION_LABEL[k]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {amortization === "constant_differe" && (
            <NumberField id="ob-differe" label="Différé d'amortissement" unit="ans" value={deferral} onChange={setDeferral} decimal={false} hint="Années pendant lesquelles seuls les intérêts sont payés." />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field id="ob-periodicite" label="Paiements">
              <NativeSelect id="ob-periodicite" value={periods} onChange={(e) => setPeriods(e.target.value)}>
                {[1, 2, 4, 12].map((p) => (
                  <option key={p} value={p}>
                    {PERIODICITY_LABEL[p]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="ob-jouissance" label="Date de jouissance" optional>
              <Input id="ob-jouissance" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10" />
            </Field>
          </div>
          <NumberField id="ob-impot" label="Impôt sur les intérêts" unit="%" value={tax} onChange={setTax} hint="Selon le pays et l'émetteur (souvent indiqué dans la note d'information) ; 0 % si exonéré." />
          <NumberField id="ob-prix" label="Prix payé par titre" unit="FCFA" value={price} onChange={setPrice} optional hint="Pour calculer votre rendement réel si vous achetez au-dessus ou au-dessous du nominal." />
          {!check.ok && <p role="alert" className="text-xs text-negative">{check.error}</p>}
        </div>
      </SectionCard>

      {schedule ? (
        <div className="min-w-0 space-y-6">
          <SectionCard title="Ce que vous recevez">
            <dl className="divide-y">
              <ResultLine label="Montant investi au nominal" value={formatFCFA(schedule.invested)} />
              <ResultLine label="Intérêts bruts" value={formatFCFA(schedule.totalInterestGross, { decimals: 0 })} />
              {schedule.totalTax > 0 && <ResultLine label="Impôt sur les intérêts" value={formatFCFA(-schedule.totalTax, { decimals: 0 })} />}
              <ResultLine label="Intérêts nets" value={formatFCFA(schedule.totalInterestNet, { decimals: 0 })} tone="positive" />
              <ResultLine label="Total reçu (intérêts nets + capital)" value={formatFCFA(schedule.totalReceived, { decimals: 0 })} strong />
              {life != null && <ResultLine label="Durée de vie moyenne du capital" value={`${formatNumber(life, 2)} ans`} />}
              {ytm != null && (
                <ResultLine label={`Rendement actuariel ${schedule.totalTax > 0 ? "net d'impôt" : "brut"} pour ${formatFCFA(pricePerTitle)} par titre`} value={formatPct(ytm)} strong />
              )}
            </dl>
          </SectionCard>

          <SectionCard title="Échéancier" description={`${schedule.rows.length} échéance${schedule.rows.length > 1 ? "s" : ""}, montants en FCFA pour ${formatNumber(input.quantity)} titre${input.quantity > 1 ? "s" : ""}`} contentClassName="p-0">
            <ScrollRegion label="Échéancier, tableau défilant" className="max-h-[480px] overflow-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="sticky top-0 border-b bg-card text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left font-medium">Échéance</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Encours début</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Intérêts {schedule.totalTax > 0 ? "nets" : ""}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Capital remboursé</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Total reçu</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Encours fin</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {schedule.rows.map((r) => (
                    <tr key={r.period}>
                      <td className="px-4 py-2 whitespace-nowrap">{r.date ? formatDate(r.date) : `n° ${r.period}`}</td>
                      <td className="tabular px-3 py-2 text-right">{money(r.outstandingStart)}</td>
                      <td className="tabular px-3 py-2 text-right">{money(r.interestNet)}</td>
                      <td className="tabular px-3 py-2 text-right">{money(r.principal)}</td>
                      <td className="tabular px-3 py-2 text-right font-medium">{money(r.totalNet)}</td>
                      <td className="tabular px-4 py-2 text-right">{money(r.outstandingEnd)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t font-semibold">
                  <tr>
                    <td className="px-4 py-2">Total</td>
                    <td />
                    <td className="tabular px-3 py-2 text-right">{money(schedule.totalInterestNet)}</td>
                    <td className="tabular px-3 py-2 text-right">{money(schedule.totalPrincipal)}</td>
                    <td className="tabular px-3 py-2 text-right">{money(schedule.totalReceived)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </ScrollRegion>
          </SectionCard>

          <FormulaNote>
            <p>
              <strong>Intérêts d&apos;une échéance</strong> = capital restant dû × taux annuel ÷ nombre de paiements par an. Exemple : 10 000 FCFA à 6,4 % payés chaque année
              rapportent 640 FCFA la première année.
            </p>
            <p>
              <strong>Amortissement constant</strong> : le nominal est remboursé par parts égales à chaque échéance, les intérêts baissent donc au fil du temps.{" "}
              <strong>Avec différé</strong> : seuls les intérêts sont payés pendant le différé. <strong>In fine</strong> : tout le capital revient à la dernière échéance.
            </p>
            <p>
              <strong>Rendement actuariel</strong> : taux qui égalise le prix payé et la valeur actuelle des flux reçus, exprimé en taux annuel équivalent. Il suppose un achat
              à la date de jouissance, sans coupon couru ni frais. Vérifiez toujours les modalités exactes (dates, arrondis, fiscalité) dans la note d&apos;information de
              l&apos;emprunt.
            </p>
          </FormulaNote>
        </div>
      ) : (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Corrigez les champs signalés pour voir l&apos;échéancier.</p>
      )}
    </div>
  );
}
