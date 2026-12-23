import type { Metadata } from "next";
import Link from "next/link";
import { SgiFeeComparator, type SgiFeeRow } from "@/components/tools/sgi-fee-comparator";
import { ToolShell } from "@/components/tools/tool-shell";
import { getSgiFeeList } from "@/server/queries/sgi-tariffs";

export const metadata: Metadata = { title: "Frais des SGI" };

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} %`;

export default async function SgiFeesPage() {
  const list = await getSgiFeeList();
  const rows: SgiFeeRow[] = list.map((a) => ({
    id: a.id,
    name: a.name,
    country: a.country,
    accountMinimum: a.account_minimum,
    tariff: a.tariff
      ? {
          highlights: a.tariff.highlights ?? { courtage: null, dossier: null, conservation: null, tenueCompte: null },
          fallbackCourtage: pct(a.tariff.schedule.buyPct),
          isMax: Boolean(a.tariff.isMax),
          exclTax: Boolean(a.tariff.exclTax),
          sourceShort: a.tariff.sourceShort ?? a.tariff.sourceLabel,
        }
      : null,
  }));
  const withGrid = rows.filter((r) => r.tariff).length;
  const official = list.filter((a) => a.tariff?.sourceKind === "decision_amf").length;

  return (
    <ToolShell slug="frais-sgi">
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>
          <strong className="text-foreground">{withGrid} SGI sur {list.length}</strong> ont leur grille dans BRVM PILOT, dont {official} reprises des décisions
          d&apos;homologation de l&apos;AMF-UMOA publiées sur brvm.org. Ces grilles donnent le plus souvent des{" "}
          <strong className="text-foreground">taux maximum</strong> : votre SGI peut vous appliquer moins, son avis d&apos;opéré fait foi.
        </p>
        <p>
          À chaque achat ou vente s&apos;ajoutent, pour toutes les SGI, la commission de la BRVM (0,2 %) et celle du Dépositaire Central (0,1 %), ainsi que les taxes du
          pays. Lorsque vous enregistrez une opération dans votre{" "}
          <Link href="/portefeuille" className="text-gold-text underline underline-offset-2">
            portefeuille
          </Link>
          , la grille de votre SGI s&apos;affiche dès que vous indiquez son nom.
        </p>
      </div>
      <SgiFeeComparator rows={rows} />
      <p className="text-xs leading-relaxed text-muted-foreground">
        Sources : décisions d&apos;homologation des tarifs de l&apos;AMF-UMOA (anciennement CREPMF) publiées par la BRVM et, pour les SGI dont la décision n&apos;est pas
        en ligne, le relevé des grilles homologuées de Rich Bourse du 23/12/2026, transmis avec son accord. Les dépôts minimum pour ouvrir un compte viennent de ce même
        relevé. BRVM PILOT vérifie chaque semaine les nouvelles décisions publiées. Comparer les frais aide à choisir sa SGI en connaissance de cause : ce n&apos;est pas
        une recommandation.
      </p>
    </ToolShell>
  );
}
