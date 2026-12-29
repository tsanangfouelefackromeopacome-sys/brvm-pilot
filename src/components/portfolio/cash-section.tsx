import { TriangleAlert } from "lucide-react";
import { SectionCard } from "@/components/common/section-card";
import { CASH_KIND_LABELS, type CashSummary } from "@/lib/finance/cash";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CashMovementRow } from "@/server/queries/cash";
import { AddCashMovementButton, DeleteCashMovementButton } from "./cash-form";

export interface CashView {
  /** Un résumé par portefeuille suivi (vue « Tous les portefeuilles » : plusieurs) */
  rows: { portfolioName: string; summary: CashSummary }[];
  total: {
    opening: number;
    deposits: number;
    withdrawals: number;
    accountFees: number;
    buys: number;
    sells: number;
    dividends: number;
    balance: number;
    ignored: number;
  };
  movements: (CashMovementRow & { portfolioName: string })[];
  securitiesValue: number;
  /** Dividendes perçus enregistrés sans portefeuille (non comptés) */
  unlinkedDividends: number;
}

function Line({
  label,
  value,
  sign,
  strong,
}: {
  label: string;
  value: number;
  sign: "+" | "−" | "=";
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 py-1.5",
        strong && "border-t pt-2.5 font-semibold",
      )}
    >
      <dt className={cn(!strong && "text-muted-foreground")}>
        <span aria-hidden className="mr-1.5 inline-block w-3 text-center">
          {sign}
        </span>
        {label}
      </dt>
      <dd className={cn("tabular", strong && value < 0 && "text-negative")}>
        {formatFCFA(value)}
      </dd>
    </div>
  );
}

export function CashSection({
  view,
  portfolios,
  defaultPortfolioId,
  withStart,
  showPortfolio,
}: {
  view: CashView;
  portfolios: { id: string; name: string }[];
  defaultPortfolioId: string;
  withStart: string[];
  showPortfolio: boolean;
}) {
  const { rows, total, movements } = view;
  const tracked = rows.length > 0;
  const add = (
    <AddCashMovementButton
      portfolios={portfolios}
      defaultPortfolioId={defaultPortfolioId}
      withStart={withStart}
      variant={tracked ? "outline" : "default"}
      label={
        tracked ? "Ajouter un mouvement" : "Commencer le suivi des espèces"
      }
    />
  );

  return (
    <SectionCard
      title="Espèces du compte"
      description="Argent disponible sur votre compte chez la SGI, calculé d'après vos saisies"
      action={tracked ? add : undefined}
    >
      {!tracked ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Enregistrez le solde espèces de votre dernier relevé SGI (solde de
            départ), puis vos dépôts et retraits. BRVM PILOT déduit ensuite vos
            achats (frais compris) et ajoute vos ventes et vos dividendes perçus
            : vous savez à tout moment combien il vous reste pour investir.
          </p>
          {add}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">
                Espèces disponibles
              </p>
              <p
                className={cn(
                  "tabular mt-1 text-xl font-semibold",
                  total.balance < 0 && "text-negative",
                )}
              >
                {formatFCFA(total.balance)}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">
                Titres au dernier cours
              </p>
              <p className="tabular mt-1 text-xl font-semibold">
                {formatFCFA(view.securitiesValue)}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Total du compte</p>
              <p className="tabular mt-1 text-xl font-semibold">
                {formatFCFA(view.securitiesValue + total.balance)}
              </p>
            </div>
          </div>

          <dl className="max-w-xl text-sm">
            {total.opening !== 0 ||
            rows.some((r) => r.summary.start.kind === "solde_depart") ? (
              <Line sign="+" label="Solde de départ" value={total.opening} />
            ) : null}
            <Line sign="+" label="Dépôts" value={total.deposits} />
            <Line sign="−" label="Retraits" value={total.withdrawals} />
            <Line sign="−" label="Frais du compte" value={total.accountFees} />
            <Line
              sign="−"
              label="Achats (frais de courtage compris)"
              value={total.buys}
            />
            <Line
              sign="+"
              label="Ventes (nettes des frais de courtage)"
              value={total.sells}
            />
            <Line
              sign="+"
              label="Dividendes nets perçus"
              value={total.dividends}
            />
            <Line
              sign="="
              label="Espèces disponibles"
              value={total.balance}
              strong
            />
          </dl>

          <ul className="space-y-1 text-xs text-muted-foreground">
            {rows.map((r) => (
              <li key={r.portfolioName}>
                {showPortfolio && (
                  <span className="font-medium text-foreground">
                    {r.portfolioName} :{" "}
                  </span>
                )}
                {r.summary.start.kind === "solde_depart"
                  ? `${showPortfolio ? "s" : "S"}uivi à partir du solde de départ du ${formatDate(r.summary.start.date)} (opérations des jours suivants)`
                  : `${showPortfolio ? "s" : "S"}uivi depuis le premier mouvement d'espèces, le ${formatDate(r.summary.start.date)}`}
                {r.summary.ignored > 0 &&
                  ` ; ${r.summary.ignored} opération${r.summary.ignored > 1 ? "s" : ""} antérieure${r.summary.ignored > 1 ? "s" : ""} non comptée${r.summary.ignored > 1 ? "s" : ""}`}
                .
              </li>
            ))}
          </ul>

          {rows
            .filter((r) => r.summary.firstNegative)
            .map((r) => (
              <p
                key={`neg-${r.portfolioName}`}
                className="flex gap-2 rounded-lg border border-negative/30 bg-negative-soft p-3 text-sm"
              >
                <TriangleAlert
                  className="mt-0.5 size-4 shrink-0 text-negative"
                  aria-hidden
                />
                <span>
                  {showPortfolio ? `${r.portfolioName} : l` : "L"}e solde
                  calculé passe sous zéro le{" "}
                  {formatDate(r.summary.firstNegative!.date)} (
                  {formatFCFA(r.summary.firstNegative!.balance)}). Un dépôt, une
                  vente ou un dividende n&apos;a peut-être pas été enregistré :
                  comparez avec le relevé espèces de votre SGI.
                </span>
              </p>
            ))}

          <div className="relative -mx-1 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">
                Mouvements d&apos;espèces enregistrés
              </caption>
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Date
                  </th>
                  {showPortfolio && (
                    <th scope="col" className="px-1 py-2 text-left font-medium">
                      Portefeuille
                    </th>
                  )}
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Mouvement
                  </th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">
                    Montant
                  </th>
                  <th scope="col" className="px-1 py-2 text-left font-medium">
                    Notes
                  </th>
                  <th scope="col" className="px-1 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="tabular px-1 py-2">{formatDate(m.date)}</td>
                    {showPortfolio && (
                      <td className="px-1 py-2">{m.portfolioName}</td>
                    )}
                    <td className="px-1 py-2">{CASH_KIND_LABELS[m.kind]}</td>
                    <td
                      className={cn(
                        "tabular px-1 py-2 text-right",
                        m.kind === "depot" && "text-positive",
                        (m.kind === "retrait" || m.kind === "frais") &&
                          "text-negative",
                      )}
                    >
                      {m.kind === "depot"
                        ? "+"
                        : m.kind === "solde_depart"
                          ? ""
                          : "−"}
                      {formatFCFA(m.amount)}
                    </td>
                    <td className="max-w-[240px] truncate px-1 py-2 text-muted-foreground">
                      {m.notes ?? ""}
                    </td>
                    <td className="px-1 py-2 text-right">
                      <DeleteCashMovementButton
                        id={m.id}
                        label={`le mouvement « ${CASH_KIND_LABELS[m.kind]} » du ${formatDate(m.date)}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-muted-foreground">
            Les achats et ventes sont comptés à leur date d&apos;opération ; la
            SGI les règle quelques jours plus tard (règlement-livraison), son
            relevé peut donc différer pendant ce délai. Un écart durable signale
            une opération oubliée (frais, dividende, dépôt).
            {view.unlinkedDividends > 0 &&
              ` ${view.unlinkedDividends} dividende${view.unlinkedDividends > 1 ? "s" : ""} perçu${view.unlinkedDividends > 1 ? "s" : ""} enregistré${view.unlinkedDividends > 1 ? "s" : ""} sans portefeuille ne ${view.unlinkedDividends > 1 ? "sont" : "est"} pas compté${view.unlinkedDividends > 1 ? "s" : ""}.`}
          </p>
        </div>
      )}
    </SectionCard>
  );
}
