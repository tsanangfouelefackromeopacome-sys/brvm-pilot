import type { Metadata } from "next";
import { ChevronLeft, ExternalLink, FileText, Globe } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { brokerShortName } from "@/lib/brokers/match";
import { MARKET_FEES } from "@/lib/finance/fees";
import { groupGrid } from "@/lib/finance/sgi-grid";
import { formatDate } from "@/lib/format";
import { actorWebsite, websiteLabel } from "@/lib/news/actors";
import { getSgiFeeDetail, SGI_TYPE_LABEL } from "@/server/queries/sgi-tariffs";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await getSgiFeeDetail((await params).id);
  return { title: detail ? `Frais de ${brokerShortName(detail.actor.name)}` : "Frais des SGI" };
}

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} %`;

export default async function SgiFeeDetailPage({ params }: { params: Params }) {
  const detail = await getSgiFeeDetail((await params).id);
  if (!detail) notFound();
  const { actor, tariff } = detail;
  const site = actorWebsite(actor);
  const sections = tariff ? groupGrid(tariff.lines) : [];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link data-back-link href="/outils/frais-sgi" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />
          Frais de toutes les SGI
        </Link>
        <PageHeader eyebrow="Grille tarifaire" title={actor.name} description={actor.country ?? undefined} />
      </div>

      {tariff ? (
        <>
          <section className="space-y-2 rounded-xl border bg-card p-4 text-sm" aria-labelledby="source">
            <h2 id="source" className="flex items-center gap-1.5 font-semibold">
              <FileText className="size-4 text-gold-text" aria-hidden /> Source
            </h2>
            <p>
              {tariff.sourceUrl ? (
                <a href={tariff.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-gold-text underline underline-offset-2">
                  {tariff.sourceLabel} <ExternalLink className="size-3 shrink-0" aria-hidden />
                  <span className="sr-only">(nouvel onglet)</span>
                </a>
              ) : (
                tariff.sourceLabel
              )}
            </p>
            <p className="flex flex-wrap gap-1.5">
              {tariff.isMax && <Badge variant="outline">Taux maximum : la SGI peut appliquer moins</Badge>}
              {tariff.exclTax && <Badge variant="outline">Montants hors taxes</Badge>}
              {tariff.range && <Badge variant="outline">Courtage : {tariff.range}</Badge>}
            </p>
            {tariff.note && <p className="text-xs text-muted-foreground">{tariff.note}</p>}
            <p className="text-xs text-muted-foreground">
              Mise à jour dans BRVM PILOT le {formatDate(tariff.updatedAt)}.
              {tariff.schedule.marketFeesIncluded
                ? " Commissions BRVM et DC/BR comprises."
                : ` À chaque achat ou vente s'ajoutent la commission de la BRVM (${pct(MARKET_FEES.brvmPct)}) et celle du Dépositaire Central (${pct(MARKET_FEES.dcbrPct)}).`}
            </p>
          </section>

          {sections.length > 0 ? (
            sections.map(({ section, lines }) => (
              <section key={section} className="space-y-2" aria-labelledby={`s-${section}`}>
                <h2 id={`s-${section}`} className="text-base font-semibold">
                  {section}
                </h2>
                <div className="overflow-x-auto rounded-xl border bg-card">
                  <table className="w-full min-w-[32rem] table-fixed text-left text-sm">
                    <colgroup>
                      <col className="w-[45%]" />
                      <col className="w-[25%]" />
                      <col className="w-[30%]" />
                    </colgroup>
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Prestation
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Base de calcul
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Taux ou montant
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {lines.map((l, i) => (
                        <tr key={i} className="align-top">
                          <th scope="row" className="px-3 py-2 font-normal">
                            {l.rubrique}
                          </th>
                          <td className="px-3 py-2 text-muted-foreground">{l.base ?? "—"}</td>
                          <td className="px-3 py-2">{l.taux}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))
          ) : (
            <p className="rounded-xl border bg-card p-4 text-sm">
              Courtage : {tariff.schedule.buyPct === tariff.schedule.sellPct ? pct(tariff.schedule.buyPct) : `${pct(tariff.schedule.buyPct)} à l'achat, ${pct(tariff.schedule.sellPct)} à la vente`}
              {tariff.schedule.minCommission ? `, minimum ${tariff.schedule.minCommission.toLocaleString("fr-FR")} FCFA` : ""}. Le détail de la grille n&apos;est pas
              encore disponible.
            </p>
          )}
        </>
      ) : (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          La grille tarifaire de cette SGI n&apos;est pas encore disponible dans BRVM PILOT. Elle sera ajoutée dès que l&apos;AMF-UMOA publiera sa décision
          d&apos;homologation. En attendant, demandez-la directement à la SGI.
        </p>
      )}

      {(actor.account_minimum || site) && (
        <section className="grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2" aria-label="Ouvrir un compte">
          {actor.account_minimum && (
            <div>
              <p className="text-xs text-muted-foreground">Dépôt pour ouvrir un compte</p>
              <p className="font-medium">{actor.account_minimum}</p>
              <p className="text-xs text-muted-foreground">Relevé Rich Bourse du 23/12/2026 : à confirmer auprès de la SGI.</p>
            </div>
          )}
          {site && (
            <div>
              <p className="text-xs text-muted-foreground">Site de la SGI</p>
              <a href={site.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-gold-text hover:underline">
                <Globe className="size-3.5 shrink-0" aria-hidden /> {websiteLabel(site.url)} <ExternalLink className="size-3 shrink-0" aria-hidden />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            </div>
          )}
        </section>
      )}
      <p className="text-sm">
        <Link
          href={`/actualites/agrees?${new URLSearchParams({ type: SGI_TYPE_LABEL, q: brokerShortName(actor.name) }).toString()}`}
          className="text-gold-text underline underline-offset-2"
        >
          Coordonnées et avis des membres sur {brokerShortName(actor.name)}
        </Link>
      </p>
      <Disclaimer className="border-t pt-4" />
    </div>
  );
}
