import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AlertTriangle, History } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { SubmitButton } from "@/components/tools/submit-button";
import { ToolShell } from "@/components/tools/tool-shell";
import { Input } from "@/components/ui/input";
import { ScrollRegion } from "@/components/ui/scroll-region";
import {
  formatDate,
  formatFCFA,
  formatNumber,
  formatPct,
  trendClass,
} from "@/lib/format";
import { backtest, type BacktestResult } from "@/lib/tools/backtest";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { getStockSplits } from "@/server/queries/dividends";
import {
  getFullPriceHistory,
  getIndexValueOn,
  getLatestQuotes,
  getMarketSourceStatus,
} from "@/server/queries/market";

export const metadata: Metadata = { title: "Si j'avais investi…" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
/** « 1 000 000 », « 1000000 » ou « 1,5 » → nombre ; vide → null ; invalide → NaN */
const num = (v: string) => {
  const cleaned = v.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!cleaned) return null;
  return /^\d*\.?\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
};

export default async function BacktestPage({
  searchParams,
}: {
  searchParams: SP;
}) {
  const sp = await searchParams;
  const [quotes, source] = await Promise.all([
    getLatestQuotes(),
    getMarketSourceStatus(),
  ]);
  const isDemo = quotes.some((q) => q.isDemo);
  const values = {
    titre: one(sp.titre).toUpperCase(),
    date: one(sp.date),
    montant: one(sp.montant),
    fachat: one(sp.fachat),
    fvente: one(sp.fvente),
  };
  const quote = quotes.find((q) => q.symbol === values.titre) ?? null;
  const submitted = Boolean(values.titre || values.date || values.montant);

  let error: string | null = null;
  let result: BacktestResult | null = null;
  let firstDate: string | null = null;
  let composite: {
    from: number;
    to: number;
    fromDate: string;
    toDate: string;
  } | null = null;
  if (submitted) {
    const amount = num(values.montant);
    const buyFees = num(values.fachat) ?? 0;
    const sellFees = num(values.fvente) ?? 0;
    if (!quote) error = "Choisissez une action.";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date))
      error = "Indiquez la date de l'achat.";
    else if (amount === null || Number.isNaN(amount))
      error = "Indiquez le montant investi, en FCFA.";
    else if (Number.isNaN(buyFees) || Number.isNaN(sellFees))
      error = "Les frais s'écrivent en pourcentage, par exemple 1,5.";
    else {
      const supabase = await createClient();
      const [history, splits, { data: dividends }] = await Promise.all([
        getFullPriceHistory(quote.securityId),
        getStockSplits(),
        supabase
          .from("dividends")
          .select(
            "fiscal_year, ex_date, payment_date, amount_per_share, net_amount_per_share, withholding_rate",
          )
          .eq("security_id", quote.securityId),
      ]);
      firstDate = history[0]?.date ?? null;
      const out = backtest({
        amount,
        date: values.date,
        buyFeesPct: buyFees,
        sellFeesPct: sellFees,
        history,
        splits: splits.get(quote.securityId) ?? [],
        dividends: (dividends ?? []).map((d) => ({
          fiscalYear: d.fiscal_year,
          exDate: d.ex_date,
          paymentDate: d.payment_date,
          gross: d.amount_per_share != null ? Number(d.amount_per_share) : null,
          net:
            d.net_amount_per_share != null
              ? Number(d.net_amount_per_share)
              : null,
          ratePct:
            d.withholding_rate != null ? Number(d.withholding_rate) : null,
        })),
      });
      if (out.ok) {
        result = out.result;
        const [from, to] = await Promise.all([
          getIndexValueOn("BRVM_COMPOSITE", result.buyDate),
          getIndexValueOn("BRVM_COMPOSITE", result.lastDate),
        ]);
        if (
          from &&
          to &&
          from.date === result.buyDate &&
          to.date === result.lastDate
        )
          composite = {
            from: from.value,
            to: to.value,
            fromDate: from.date,
            toDate: to.date,
          };
      } else error = out.error;
    }
  }

  const options = [...quotes].sort((a, b) =>
    a.companyName.localeCompare(b.companyName, "fr"),
  );

  return (
    <ToolShell slug="si-j-avais-investi">
      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {quotes.length === 0 ? (
        <EmptyState
          icon={History}
          title="Aucun cours disponible"
          description="Les cours officiels n'ont pas encore été importés."
        />
      ) : (
        <>
          <SectionCard
            title="Votre achat"
            description="Sur l'historique officiel enregistré (Bulletin Officiel de la Cote, depuis janvier 2025)."
          >
            <Form
              action="/outils/si-j-avais-investi"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <Field id="sji-titre" label="Action">
                <NativeSelect
                  id="sji-titre"
                  name="titre"
                  defaultValue={values.titre}
                  required
                >
                  <option value="">Choisir une action</option>
                  {options.map((q) => (
                    <option key={q.symbol} value={q.symbol}>
                      {q.companyName} ({q.symbol})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field
                id="sji-date"
                label="Date de l'achat"
                hint="Achat au cours de clôture de cette séance, ou de la suivante si la bourse était fermée."
              >
                <Input
                  id="sji-date"
                  name="date"
                  type="date"
                  defaultValue={values.date}
                  required
                  className="h-10"
                />
              </Field>
              <Field id="sji-montant" label="Montant investi (FCFA)">
                <Input
                  id="sji-montant"
                  name="montant"
                  inputMode="numeric"
                  defaultValue={values.montant}
                  placeholder="Par exemple 500 000"
                  required
                  className="h-10"
                />
              </Field>
              <Field
                id="sji-fachat"
                label="Frais d'achat (%)"
                optional
                hint="Courtage de votre SGI et commissions BRVM et DC/BR. Vide : sans frais."
              >
                <Input
                  id="sji-fachat"
                  name="fachat"
                  inputMode="decimal"
                  defaultValue={values.fachat}
                  placeholder="Par exemple 1,5"
                  className="h-10"
                />
              </Field>
              <Field
                id="sji-fvente"
                label="Frais de vente (%)"
                optional
                hint="Pour une vente au dernier cours. Vide : sans frais."
              >
                <Input
                  id="sji-fvente"
                  name="fvente"
                  inputMode="decimal"
                  defaultValue={values.fvente}
                  placeholder="Par exemple 1,5"
                  className="h-10"
                />
              </Field>
              <div className="flex items-end">
                <SubmitButton>Calculer</SubmitButton>
              </div>
            </Form>
            <p className="mt-3 text-xs text-muted-foreground">
              Les frais de votre SGI sont dans l&apos;outil{" "}
              <Link
                href="/outils/frais-sgi"
                className="text-gold-text underline underline-offset-2"
              >
                Frais des SGI
              </Link>
              .
            </p>
          </SectionCard>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
            >
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-destructive"
                aria-hidden
              />
              {error}
            </p>
          )}

          {result && quote && (
            <Result
              result={result}
              symbol={quote.symbol}
              companyName={quote.companyName}
              amount={num(values.montant)!}
              composite={composite}
              firstDate={firstDate}
            />
          )}
        </>
      )}
    </ToolShell>
  );
}

function Result({
  result: r,
  symbol,
  companyName,
  amount,
  composite,
  firstDate,
}: {
  result: BacktestResult;
  symbol: string;
  companyName: string;
  amount: number;
  composite: { from: number; to: number } | null;
  firstDate: string | null;
}) {
  const compositePct = composite
    ? Math.round((composite.to / composite.from - 1) * 10_000) / 100
    : null;
  return (
    <SectionCard
      title={`${companyName} (${symbol})`}
      description={`Achat le ${formatDate(r.buyDate)}, valeur au ${formatDate(r.lastDate)}`}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Gain total</p>
          <p
            className={cn(
              "tabular mt-1 text-2xl font-semibold",
              trendClass(r.gain),
            )}
          >
            {formatFCFA(r.gain, { signed: true })}
          </p>
          <p className={cn("tabular text-sm", trendClass(r.returnPct))}>
            {formatPct(r.returnPct, { signed: true })} du coût d&apos;achat
          </p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">
            Valeur au dernier cours
            {r.saleFees > 0 ? ", frais de vente déduits" : ""}
          </p>
          <p className="tabular mt-1 text-2xl font-semibold">
            {formatFCFA(r.netValue)}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatNumber(r.sharesNow)} action{r.sharesNow > 1 ? "s" : ""} ×{" "}
            {formatFCFA(r.lastPrice)}
          </p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">
            Dividendes nets perçus
          </p>
          <p className="tabular mt-1 text-2xl font-semibold">
            {formatFCFA(r.receivedTotal)}
          </p>
          <p className="text-sm text-muted-foreground">
            {r.received.length} versement{r.received.length > 1 ? "s" : ""}
            {r.pending.length > 0 && `, ${r.pending.length} à recevoir`}
          </p>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-[1fr_auto] gap-x-6 gap-y-2.5 text-sm sm:max-w-xl">
        <dt className="text-muted-foreground">
          Cours d&apos;achat (clôture du {formatDate(r.buyDate)})
        </dt>
        <dd className="tabular text-right">{formatFCFA(r.buyPrice)}</dd>
        <dt className="text-muted-foreground">Actions achetées</dt>
        <dd className="tabular text-right">{formatNumber(r.sharesBought)}</dd>
        <dt className="text-muted-foreground">Montant des actions</dt>
        <dd className="tabular text-right">{formatFCFA(r.grossCost)}</dd>
        <dt className="text-muted-foreground">Frais d&apos;achat</dt>
        <dd className="tabular text-right">{formatFCFA(r.buyFees)}</dd>
        <dt className="font-medium">Coût d&apos;achat</dt>
        <dd className="tabular text-right font-medium">{formatFCFA(r.cost)}</dd>
        <dt className="text-muted-foreground">
          Non investi (reste des {formatFCFA(amount)})
        </dt>
        <dd className="tabular text-right">{formatFCFA(r.leftover)}</dd>
        {r.splitsLabel && (
          <>
            <dt className="text-muted-foreground">
              Fractionnement ({r.splitsLabel})
            </dt>
            <dd className="tabular text-right">
              {formatNumber(r.sharesNow)} action{r.sharesNow > 1 ? "s" : ""}{" "}
              aujourd&apos;hui
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">
          Valeur au dernier cours ({formatDate(r.lastDate)})
        </dt>
        <dd className="tabular text-right">{formatFCFA(r.value)}</dd>
        {r.saleFees > 0 && (
          <>
            <dt className="text-muted-foreground">Frais de vente</dt>
            <dd className="tabular text-right">− {formatFCFA(r.saleFees)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Dividendes nets perçus</dt>
        <dd className="tabular text-right">+ {formatFCFA(r.receivedTotal)}</dd>
        <dt className="font-medium">Gain total</dt>
        <dd
          className={cn("tabular text-right font-medium", trendClass(r.gain))}
        >
          {formatFCFA(r.gain, { signed: true })}
        </dd>
        <dt className="flex items-center gap-1 text-muted-foreground">
          Rendement annualisé
          <InfoHint
            label="Rendement annualisé"
            text="Rendement total ramené à une année : (1 + gain ÷ coût) puissance (365 ÷ nombre de jours), moins 1. Calculé seulement sur une durée d'au moins un an."
          />
        </dt>
        <dd className="tabular text-right">
          {r.annualizedPct !== null ? (
            formatPct(r.annualizedPct, { signed: true })
          ) : (
            <span className="text-xs text-muted-foreground">
              moins d&apos;un an ({r.days} jours)
            </span>
          )}
        </dd>
        <dt className="text-muted-foreground">Variation du cours seul</dt>
        <dd className={cn("tabular text-right", trendClass(r.priceChangePct))}>
          {formatPct(r.priceChangePct, { signed: true })}
        </dd>
        {compositePct !== null && (
          <>
            <dt className="text-muted-foreground">
              Indice BRVM Composite, mêmes dates
            </dt>
            <dd className={cn("tabular text-right", trendClass(compositePct))}>
              {formatPct(compositePct, { signed: true })}
            </dd>
          </>
        )}
      </dl>

      {r.received.length + r.pending.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-2 text-sm font-medium">Dividendes</h3>
          <ScrollRegion
            label="Dividendes de la simulation, tableau défilant"
            className="-mx-1 overflow-x-auto"
          >
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Exercice
                  </th>
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Détachement
                  </th>
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Paiement
                  </th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">
                    Net / action
                  </th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">
                    Actions
                  </th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">
                    Montant net
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...r.received, ...r.pending].map((d) => {
                  const pending = r.pending.includes(d);
                  return (
                    <tr key={`${d.fiscalYear}-${d.exDate}`}>
                      <td className="px-1 py-2">{d.fiscalYear}</td>
                      <td className="px-1 py-2 text-muted-foreground">
                        {formatDate(d.exDate)}
                      </td>
                      <td className="px-1 py-2 text-muted-foreground">
                        {formatDate(d.paymentDate)}
                        {pending && (
                          <span className="block text-[11px] text-gold-text">
                            à recevoir, non compté
                          </span>
                        )}
                      </td>
                      <td className="tabular px-1 py-2 text-right">
                        {formatFCFA(d.netPerShare, { decimals: 2 })}
                      </td>
                      <td className="tabular px-1 py-2 text-right">
                        {formatNumber(d.shares)}
                      </td>
                      <td className="tabular px-1 py-2 text-right font-medium">
                        {formatFCFA(d.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollRegion>
        </div>
      )}

      <ul className="mt-6 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        {r.excluded.map((x) => (
          <li key={x.fiscalYear} className="text-foreground">
            Dividende de l&apos;exercice {x.fiscalYear} non compté : {x.reason}.
          </li>
        ))}
        {r.buyDayNoTrade && (
          <li className="text-foreground">
            Aucun titre n&apos;a été échangé le {formatDate(r.buyDate)} : un
            achat ce jour-là n&apos;aurait peut-être pas été exécuté.
          </li>
        )}
        <li>
          Calcul au cours de clôture officiel. En pratique, le prix obtenu
          dépend des ordres présents sur le marché, et le règlement des titres
          se fait quelques jours après l&apos;achat.
        </li>
        <li>
          Dividendes : montant net publié par la BRVM, pour chaque dividende
          détaché après l&apos;achat. Ils sont comptés en espèces, sans
          réinvestissement.
        </li>
        <li>
          L&apos;impôt éventuel sur la plus-value n&apos;est pas compté : il
          dépend de votre pays de résidence.
        </li>
        <li>
          L&apos;indice BRVM Composite et la variation du cours ne comprennent
          pas les dividendes.
          {firstDate &&
            ` Historique enregistré depuis le ${formatDate(firstDate)}.`}
        </li>
        <li>
          Les performances passées ne préjugent pas des performances futures. Ce
          calcul n&apos;est pas un conseil d&apos;achat ou de vente.
        </li>
      </ul>
    </SectionCard>
  );
}
