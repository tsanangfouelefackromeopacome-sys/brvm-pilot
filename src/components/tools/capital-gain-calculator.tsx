"use client";

import { useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { formatDate, formatFCFA, formatNumber, formatPct } from "@/lib/format";
import { breakEvenPrice, capitalGainAt, capitalGainScenarios, validateCapitalGain } from "@/lib/tools/capital-gain";
import { toFieldValue, type ToolStock } from "@/lib/tools/real-stock";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormulaNote, NumberField, parseNumber, ResultLine } from "./number-field";
import { ScrollRegion } from "@/components/ui/scroll-region";

export function CapitalGainCalculator({ quotes }: { quotes: ToolStock[] }) {
  const [symbol, setSymbol] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [quantity, setQuantity] = useState("100");
  const [buyFees, setBuyFees] = useState("");
  const [sellFees, setSellFees] = useState("");
  const [tax, setTax] = useState("0");
  const [dividends, setDividends] = useState("0");
  const [sellPrice, setSellPrice] = useState("");

  const selected = quotes.find((q) => q.symbol === symbol);
  const onSelect = (s: string) => {
    setSymbol(s);
    const q = quotes.find((x) => x.symbol === s);
    if (q?.close != null) setBuyPrice(formatNumber(q.close));
  };

  const input = {
    buyPrice: parseNumber(buyPrice),
    quantity: parseNumber(quantity),
    buyFeesPct: buyFees.trim() ? parseNumber(buyFees) : 0,
    sellFeesPct: sellFees.trim() ? parseNumber(sellFees) : buyFees.trim() ? parseNumber(buyFees) : 0,
    taxPct: tax.trim() ? parseNumber(tax) : 0,
    dividendsPerShare: dividends.trim() ? parseNumber(dividends) : 0,
  };
  const empty = !buyPrice.trim();
  const error = empty ? null : validateCapitalGain(input);
  const target = sellPrice.trim() ? parseNumber(sellPrice) : Number.NaN;
  const targetError = sellPrice.trim() && !(target > 0) ? "Cours positif attendu." : undefined;
  const feesMissing = !buyFees.trim();

  const ready = !empty && !error;
  const result = ready && target > 0 ? capitalGainAt(input, target) : null;
  const scenarios = ready ? capitalGainScenarios(input) : [];
  const breakEven = ready ? breakEvenPrice(input) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <SectionCard title="Votre opération" className="lg:self-start">
        <div className="space-y-4">
          <Field id="pv-action" label="Action (pour reprendre son dernier cours)" optional hint={selected?.priceDate ? `Dernier cours de clôture publié le ${formatDate(selected.priceDate)}${selected.isDemo ? " (donnée de démonstration)" : ""}.` : undefined}>
            <NativeSelect id="pv-action" value={symbol} onChange={(e) => onSelect(e.target.value)}>
              <option value="">Saisie libre</option>
              {quotes.map((q) => (
                <option key={q.symbol} value={q.symbol}>
                  {q.companyName} ({q.symbol})
                </option>
              ))}
            </NativeSelect>
          </Field>
          {selected?.lastDividendNet != null && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-sm">
              <p className="min-w-0">
                <span className="block text-xs text-muted-foreground">Dernier dividende net de {selected.symbol} (BOC)</span>
                <span className="tabular font-medium">{formatFCFA(selected.lastDividendNet, { decimals: 2 })}</span>
                {selected.lastDividendDate && <span className="ml-1.5 text-xs text-muted-foreground">versé le {formatDate(selected.lastDividendDate)}</span>}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0"
                aria-label={`Utiliser le dernier dividende net de ${selected.symbol} dans « Dividendes nets perçus par action »`}
                onClick={() => setDividends(toFieldValue(selected.lastDividendNet ?? 0))}
              >
                Utiliser
              </Button>
            </div>
          )}
          <NumberField id="pv-achat" label="Cours d'achat" unit="FCFA" value={buyPrice} onChange={setBuyPrice} />
          <NumberField id="pv-quantite" label="Quantité" unit="actions" value={quantity} onChange={setQuantity} decimal={false} />
          <NumberField id="pv-frais-achat" label="Frais de courtage à l'achat" unit="%" value={buyFees} onChange={setBuyFees} hint="Selon la grille de votre SGI (commission, taxes et redevances)." />
          <NumberField id="pv-frais-vente" label="Frais de courtage à la vente" unit="%" value={sellFees} onChange={setSellFees} optional hint="Vide : mêmes frais qu'à l'achat." />
          <NumberField id="pv-impot" label="Impôt sur la plus-value" unit="%" value={tax} onChange={setTax} hint="Dépend de votre pays de résidence fiscale ; 0 % si vous n'êtes pas imposé." />
          <NumberField id="pv-dividendes" label="Dividendes nets perçus par action" unit="FCFA" value={dividends} onChange={setDividends} optional />
          <NumberField id="pv-vente" label="Cours de vente envisagé" unit="FCFA" value={sellPrice} onChange={setSellPrice} optional error={targetError} />
          {error && <p role="alert" className="text-xs text-negative">{error}</p>}
        </div>
      </SectionCard>

      <div className="space-y-6">
        {empty && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">Choisissez une action ou saisissez un cours d&apos;achat pour voir le calcul.</p>}
        {feesMissing && ready && (
          <p className="rounded-xl border border-gold/40 bg-gold-soft p-3 text-sm">Frais de courtage non renseignés : le calcul les compte à 0 %, ce qui surestime votre gain.</p>
        )}
        {breakEven != null && (
          <SectionCard title="Cours d'équilibre">
            <p className="tabular text-2xl font-semibold">{formatFCFA(breakEven, { decimals: breakEven < 1000 ? 2 : 0 })}</p>
            <p className="mt-1 text-sm text-muted-foreground">Cours de vente à partir duquel vous ne perdez plus d&apos;argent, frais compris (hors dividendes et impôt).</p>
          </SectionCard>
        )}
        {result && (
          <SectionCard title={`Si vous vendez à ${formatFCFA(result.sellPrice)}`}>
            <dl className="divide-y">
              <ResultLine label="Coût d'achat, frais compris" value={formatFCFA(result.cost)} />
              <ResultLine label="Produit de la vente, frais déduits" value={formatFCFA(result.proceeds)} />
              <ResultLine label="Plus ou moins-value avant impôt" value={formatFCFA(result.grossGain, { signed: true })} tone={result.grossGain >= 0 ? "positive" : "negative"} />
              {result.tax > 0 && <ResultLine label="Impôt" value={formatFCFA(-result.tax)} />}
              {result.dividends > 0 && <ResultLine label="Dividendes perçus" value={formatFCFA(result.dividends, { signed: true })} />}
              <ResultLine label="Gain total" value={formatFCFA(result.totalGain, { signed: true })} tone={result.totalGain >= 0 ? "positive" : "negative"} strong />
              <ResultLine label="Rentabilité de l'opération" value={formatPct(result.returnPct, { signed: true })} tone={result.returnPct >= 0 ? "positive" : "negative"} />
            </dl>
          </SectionCard>
        )}
        {scenarios.length > 0 && (
          <SectionCard title="Selon l'évolution du cours" description="Gain total pour différents cours de vente, frais, impôt et dividendes compris" contentClassName="p-0">
            <ScrollRegion label="Gain selon le cours de vente, tableau défilant" className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left font-medium">Évolution du cours</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Cours de vente</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Gain total</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Rentabilité</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {scenarios.map((s) => (
                    <tr key={s.changePct} className={cn(s.changePct === 0 && "bg-muted/40")}>
                      <td className="px-4 py-2">{s.changePct === 0 ? "Inchangé" : `${s.changePct > 0 ? "+" : "−"}${Math.abs(s.changePct)} %`}</td>
                      <td className="tabular px-3 py-2 text-right">{formatNumber(s.sellPrice, s.sellPrice < 1000 && !Number.isInteger(s.sellPrice) ? 2 : 0)}</td>
                      <td className={cn("tabular px-3 py-2 text-right font-medium", s.totalGain >= 0 ? "text-positive" : "text-negative")}>{formatFCFA(s.totalGain, { signed: true })}</td>
                      <td className={cn("tabular px-4 py-2 text-right", s.returnPct >= 0 ? "text-positive" : "text-negative")}>{formatPct(s.returnPct, { signed: true })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollRegion>
          </SectionCard>
        )}
        <FormulaNote>
          <p>
            <strong>Coût</strong> = cours d&apos;achat × quantité × (1 + frais d&apos;achat). <strong>Produit</strong> = cours de vente × quantité × (1 − frais de vente).
          </p>
          <p>
            <strong>Plus-value</strong> = produit − coût. L&apos;impôt ne s&apos;applique qu&apos;à une plus-value positive. <strong>Gain total</strong> = plus-value après impôt + dividendes
            nets perçus.
          </p>
          <p>
            <strong>Cours d&apos;équilibre</strong> = cours d&apos;achat × (1 + frais d&apos;achat) ÷ (1 − frais de vente). Les scénarios sont des hypothèses de calcul, pas des
            prévisions : à la BRVM, un cours ne peut varier que de 7,5 % par séance.
          </p>
        </FormulaNote>
      </div>
    </div>
  );
}
