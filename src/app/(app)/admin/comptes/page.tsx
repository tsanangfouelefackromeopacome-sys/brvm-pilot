import type { Metadata } from "next";
import Form from "next/form";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  FinancialProposals,
  type ProposalRow,
} from "@/components/admin/financial-proposals";
import { FinancialsForm } from "@/components/admin/financials-form";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { formatCompactFCFA, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteCompanyFinancialsAction } from "@/server/actions/admin/financials";

export const metadata: Metadata = {
  title: "Comptes des sociétés · Administration",
};

export default async function AdminFinancialsPage({
  searchParams,
}: {
  searchParams: Promise<{ societe?: string }>;
}) {
  const { societe } = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase
    .from("companies")
    .select("id, name, securities(symbol)")
    .order("name");
  const list = (companies ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name,
      symbol: c.securities?.[0]?.symbol ?? "",
    }))
    .filter((c) => c.symbol);
  const company =
    list.find((c) => c.id === societe || c.symbol === societe?.toUpperCase()) ??
    null;
  const [{ data: proposals }, { count: unreadable }, { data: source }] =
    await Promise.all([
      supabase
        .from("company_financial_proposals")
        .select(
          "id, fiscal_year, scope, revenue_label, revenue, net_income, equity, equity_total, investment_subsidies, regulated_provisions, shares_outstanding, unit_label, pages, warnings, created_at, companies(name), company_publications(title, url, published_on)",
        )
        .eq("status", "a_verifier")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("company_financial_proposals")
        .select("id", { count: "exact", head: true })
        .eq("status", "illisible"),
      supabase
        .from("data_sources")
        .select("sync_state")
        .eq("code", "brvm_rapports")
        .maybeSingle(),
    ]);
  const state = source?.sync_state as { unmapped?: unknown } | null;
  const unmapped = Array.isArray(state?.unmapped)
    ? state.unmapped.filter((x): x is string => typeof x === "string")
    : [];
  const { data: rows } = company
    ? await supabase
        .from("company_financials")
        .select("*")
        .eq("company_id", company.id)
        .order("fiscal_year", { ascending: false })
    : { data: [] };

  return (
    <div className="space-y-4">
      <FinancialProposals
        rows={(proposals ?? []) as ProposalRow[]}
        unreadable={unreadable ?? 0}
        unmapped={unmapped}
      />
      <p className="max-w-3xl text-sm text-muted-foreground">
        Saisissez les comptes annuels publiés par les sociétés cotées (rapport
        annuel, états financiers certifiés), avec le lien du document. Ils
        s&apos;affichent dans le tableau « Données financières » de la fiche de
        l&apos;action. Aucun chiffre n&apos;est publié sans validation :
        recopiez-les depuis le document officiel, ou validez les chiffres
        proposés par l&apos;IA ci-dessus après les avoir comparés au document.
      </p>
      <Form action="/admin/comptes" className="flex flex-wrap items-end gap-2">
        <label htmlFor="societe" className="w-full text-sm font-medium">
          Société
        </label>
        <NativeSelect
          id="societe"
          name="societe"
          defaultValue={company?.id ?? ""}
          className="max-w-md"
        >
          <option value="" disabled>
            Choisir une société…
          </option>
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.symbol} — {c.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Afficher
        </Button>
      </Form>

      {company && (
        <>
          <SectionCard
            title={`${company.symbol} — ${company.name}`}
            description="Exercices enregistrés (montants en FCFA)"
            action={
              <Link
                href={`/marche/${company.symbol}`}
                className="text-sm underline underline-offset-2"
              >
                Voir la fiche
              </Link>
            }
          >
            {!rows?.length ? (
              <p className="text-sm text-muted-foreground">
                Aucun exercice enregistré pour cette société.
              </p>
            ) : (
              <div className="relative -mx-1 overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th
                        scope="col"
                        className="px-1 py-2 text-left font-medium"
                      >
                        Exercice
                      </th>
                      <th
                        scope="col"
                        className="px-1 py-2 text-right font-medium"
                      >
                        Chiffre d&apos;affaires / PNB
                      </th>
                      <th
                        scope="col"
                        className="px-1 py-2 text-right font-medium"
                      >
                        Résultat net
                      </th>
                      <th
                        scope="col"
                        className="px-1 py-2 text-right font-medium"
                      >
                        Capitaux propres
                      </th>
                      <th
                        scope="col"
                        className="px-1 py-2 text-right font-medium"
                      >
                        Actions
                      </th>
                      <th
                        scope="col"
                        className="px-1 py-2 text-left font-medium"
                      >
                        Source
                      </th>
                      <th scope="col" className="px-1 py-2">
                        <span className="sr-only">Supprimer</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-1 py-2">
                          {r.fiscal_year}
                          {r.is_demo && (
                            <span className="ml-1 text-[10px] text-gold-text">
                              fictif
                            </span>
                          )}
                        </td>
                        <td className="tabular px-1 py-2 text-right">
                          {formatCompactFCFA(r.revenue)}
                        </td>
                        <td className="tabular px-1 py-2 text-right">
                          {formatCompactFCFA(r.net_income)}
                        </td>
                        <td className="tabular px-1 py-2 text-right">
                          {formatCompactFCFA(r.equity)}
                        </td>
                        <td className="tabular px-1 py-2 text-right">
                          {r.shares_outstanding
                            ? formatNumber(r.shares_outstanding)
                            : "—"}
                        </td>
                        <td className="max-w-[220px] px-1 py-2">
                          {r.source_url ? (
                            <a
                              href={r.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline underline-offset-2"
                            >
                              <span className="truncate">
                                {r.source_label || "Document"}
                              </span>
                              <ExternalLink
                                className="size-3 shrink-0"
                                aria-hidden
                              />
                              <span className="sr-only">(nouvel onglet)</span>
                            </a>
                          ) : (
                            r.source_label || "—"
                          )}
                        </td>
                        <td className="px-1 py-2 text-right">
                          <ConfirmActionButton
                            action={deleteCompanyFinancialsAction.bind(
                              null,
                              r.id,
                            )}
                            label="Supprimer"
                            variant="ghost"
                            destructive
                            confirmTitle={`Supprimer l'exercice ${r.fiscal_year} ?`}
                            confirmText="Les chiffres de cet exercice disparaîtront de la fiche de l'action."
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Ajouter ou corriger un exercice"
            description="Un exercice déjà saisi est remplacé par la nouvelle saisie."
          >
            <FinancialsForm key={company.id} companyId={company.id} />
          </SectionCard>
        </>
      )}
    </div>
  );
}
