import { ExternalLink, TriangleAlert } from "lucide-react";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { formatCompactFCFA, formatDate, formatNumber } from "@/lib/format";
import {
  approveFinancialProposalAction,
  rejectFinancialProposalAction,
} from "@/server/actions/admin/financials";

export interface ProposalRow {
  id: string;
  fiscal_year: number | null;
  scope: string | null;
  revenue_label: string | null;
  revenue: number | null;
  net_income: number | null;
  equity: number | null;
  equity_total: number | null;
  investment_subsidies: number | null;
  regulated_provisions: number | null;
  shares_outstanding: number | null;
  unit_label: string | null;
  pages: string | null;
  warnings: string[];
  created_at: string;
  companies: { name: string } | null;
  company_publications: {
    title: string;
    url: string | null;
    published_on: string;
  } | null;
}

const SCOPE: Record<string, string> = {
  consolides: "Comptes consolidés",
  sociaux: "Comptes sociaux",
};

/** Chiffres lus par l'IA dans les états financiers, à comparer au document avant publication. */
export function FinancialProposals({
  rows,
  unreadable,
  unmapped,
}: {
  rows: ProposalRow[];
  unreadable: number;
  unmapped: string[];
}) {
  return (
    <SectionCard
      title="Chiffres proposés par l'IA (à vérifier)"
      description="Lus automatiquement dans les états financiers annuels publiés sur brvm.org. Rien n'est publié avant votre validation."
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune proposition en attente. Les nouveaux états financiers sont lus
          plusieurs fois par jour.
        </p>
      ) : (
        <ul className="space-y-4">
          {rows.map((p) => {
            const pub = p.company_publications;
            return (
              <li key={p.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {p.companies?.name ?? "Société"} · exercice {p.fiscal_year}
                  </p>
                  {pub?.url && (
                    <a
                      href={pub.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm underline underline-offset-2"
                    >
                      Ouvrir le document{p.pages ? ` (pages ${p.pages})` : ""}{" "}
                      <ExternalLink className="size-3.5" aria-hidden />
                      <span className="sr-only">(nouvel onglet)</span>
                    </a>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pub?.title}
                  {pub?.published_on
                    ? `, publié le ${formatDate(pub.published_on)}`
                    : ""}
                  . {p.scope ? SCOPE[p.scope] : "Périmètre non précisé"} ;
                  montants lus en {p.unit_label}, convertis en FCFA.
                </p>
                <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">
                      {p.revenue_label ?? "Chiffre d'affaires / PNB"}
                    </dt>
                    <dd className="tabular">{formatCompactFCFA(p.revenue)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Résultat net</dt>
                    <dd className="tabular">
                      {formatCompactFCFA(p.net_income)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">
                        Capitaux propres (hors subventions et provisions
                        réglementées)
                      </dt>
                      <dd className="tabular">{formatCompactFCFA(p.equity)}</dd>
                    </div>
                    {p.equity_total !== null && p.equity_total !== p.equity && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Total de la rubrique au bilan{" "}
                        {formatCompactFCFA(p.equity_total)}, moins provisions
                        réglementées{" "}
                        {formatCompactFCFA(p.regulated_provisions ?? 0)} et
                        subventions d&apos;investissement{" "}
                        {formatCompactFCFA(p.investment_subsidies ?? 0)}.
                      </p>
                    )}
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">
                      Nombre d&apos;actions
                    </dt>
                    <dd className="tabular">
                      {p.shares_outstanding
                        ? formatNumber(p.shares_outstanding)
                        : "—"}
                    </dd>
                  </div>
                </dl>
                {p.warnings.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {p.warnings.map((w) => (
                      <li key={w} className="flex gap-2 text-negative">
                        <TriangleAlert
                          className="mt-0.5 size-4 shrink-0"
                          aria-hidden
                        />{" "}
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <ConfirmActionButton
                    action={approveFinancialProposalAction.bind(null, p.id)}
                    label="Valider et publier"
                    variant="default"
                    confirmTitle={`Publier l'exercice ${p.fiscal_year} ?`}
                    confirmText="Confirmez que vous avez comparé chaque chiffre au document. Un exercice déjà saisi pour cette société sera remplacé."
                  />
                  <ConfirmActionButton
                    action={rejectFinancialProposalAction.bind(null, p.id)}
                    label="Rejeter"
                    confirmTitle="Rejeter cette proposition ?"
                    confirmText="Elle ne sera pas publiée. Vous pourrez saisir les bons chiffres vous-même."
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(unreadable > 0 || unmapped.length > 0) && (
        <div className="mt-4 space-y-1 text-xs text-muted-foreground">
          {unreadable > 0 && (
            <p>
              {unreadable} document(s) écarté(s) par les contrôles (pas
              d&apos;états financiers annuels, exercice ou unité illisible) : à
              saisir à la main si besoin.
            </p>
          )}
          {unmapped.length > 0 && (
            <p>
              Émetteurs de brvm.org sans action cotée suivie (obligations, fonds
              de titrisation, sociétés radiées) : {unmapped.join(", ")}.
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}
