import type { Metadata } from "next";
import { ArrowLeft, ChevronLeft, ChevronRight, ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { ContentActions } from "@/components/inspiration/content-actions";
import { QuoteCardActions } from "@/components/inspiration/quote-card-actions";
import { ReportDetails, ReportFigures, reportImageAlt } from "@/components/market/report-content";
import { UnusualMoves } from "@/components/market/unusual-moves";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { REPORT_IMAGE_HEIGHT, REPORT_IMAGE_WIDTH, reportCaption, reportFileName, reportImagePath, reportSharePath, type ReportData } from "@/lib/market/reports";
import { unusualMoves } from "@/lib/market/unusual";
import { publicSiteUrl, siteUrl } from "@/lib/site";
import { getStockSplits } from "@/server/queries/dividends";
import { getLatestQuotes, getSessionWindow } from "@/server/queries/market";
import { adjacentReports, getReport } from "@/server/queries/reports";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const report = await getReport((await params).slug);
  return { title: report?.title ?? "Bilan du marché" };
}

/**
 * Bilan en image d'une séance ou d'un mois (ouvert depuis la notification) :
 * l'image à télécharger ou partager, le résumé et les chiffres en tableaux.
 */
export default async function ReportPage({ params }: { params: Params }) {
  await requireUser();
  const report = await getReport((await params).slug);
  if (!report) notFound();
  const data = report.data as unknown as ReportData;
  const { prev, next } = await adjacentReports(report);
  const imagePath = reportImagePath(report);
  const isDaily = report.kind === "seance";
  // Légende courte publiée avec l'image (le détail des chiffres est déjà sur l'image)
  const caption = reportCaption(data, publicSiteUrl(reportSharePath(report.slug)));
  // Hors de l'ordinaire : séance comparée aux 20 précédentes de chaque action
  const unusual =
    data.kind === "seance"
      ? await Promise.all([getSessionWindow(data.date), getStockSplits(), getLatestQuotes()]).then(([rows, splits, quotes]) => ({
          moves: unusualMoves(rows, data.date, splits),
          names: new Map(quotes.filter((q) => !q.isDemo).map((q) => [q.securityId, { symbol: q.symbol, companyName: q.companyName }])),
        }))
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link data-back-link href="/marche/bilans" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Bilans en image
      </Link>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="space-y-3 lg:sticky lg:top-20">
          <a href={imagePath} target="_blank" rel="noopener" className="block overflow-hidden rounded-2xl border bg-black shadow-xl" title="Ouvrir l'image en grand">
            {/* eslint-disable-next-line @next/next/no-img-element -- image générée par le serveur, déjà au bon format */}
            <img src={imagePath} width={REPORT_IMAGE_WIDTH} height={REPORT_IMAGE_HEIGHT} alt={reportImageAlt(data, report.title)} className="h-auto w-full" />
          </a>
          <nav aria-label="Autres bilans" className="flex items-center justify-between gap-3 text-sm">
            {prev ? (
              <Link href={`/marche/bilans/${prev.slug}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                <ChevronLeft className="size-4" aria-hidden /> {isDaily ? "Séance précédente" : "Mois précédent"}
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`/marche/bilans/${next.slug}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                {isDaily ? "Séance suivante" : "Mois suivant"} <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </nav>
        </div>

        <section className="rounded-2xl border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-gold-text uppercase">
              <ChartNoAxesColumn className="size-4" aria-hidden /> {isDaily ? "Bilan de la séance" : "Bilan du mois"}
            </p>
            {report.provisional && <Badge variant="outline">{isDaily ? "Chiffres de clôture provisoires" : "Dernière séance provisoire"}</Badge>}
            {report.status !== "publie" && <Badge variant="outline">Masqué : aperçu administrateur</Badge>}
          </div>
          <h1 className="mt-4 text-2xl leading-snug font-semibold tracking-tight sm:text-[26px]">{report.title}</h1>

          <div className="mt-6 border-t pt-5">
            <h2 className="text-sm font-semibold">Partager l&apos;image</h2>
            <p className="mt-1 text-sm text-muted-foreground">Pour vos statuts WhatsApp, vos groupes et votre communauté. La légende ci-dessous accompagne l&apos;image.</p>
            <QuoteCardActions
              className="mt-3"
              quoteId={report.id}
              entityType="market_report"
              imagePath={imagePath}
              downloadPath={reportImagePath(report, true)}
              fileName={reportFileName(report.slug)}
              shareText={caption}
            />
          </div>
          <div className="mt-6 border-t pt-5">
            <h2 className="text-sm font-semibold">Légende à publier avec l&apos;image</h2>
            <p className="mt-3 rounded-xl border bg-muted/20 px-4 py-3 text-sm leading-relaxed whitespace-pre-line">{caption}</p>
            <ContentActions
              className="mt-3"
              entityType="market_report"
              entityId={report.id}
              showFavorite={false}
              text={report.title}
              message={caption}
              shareUrl={siteUrl(reportSharePath(report.slug))}
            />
          </div>
          <ReportDetails
            className="mt-6"
            text={report.summary}
            note={
              report.ai_generated && !report.edited_by
                ? "Texte rédigé par l'IA à partir des seuls chiffres de ce bilan. Avant publication, l'application vérifie chaque chiffre, chaque valeur citée et le sens de chaque variation ; un texte qui ne passe pas ce contrôle est remplacé par le résumé standard."
                : undefined
            }
          />
          {isDaily && (
            <p className="mt-6 border-t pt-5 text-sm text-muted-foreground">
              L&apos;effet de cette séance sur vos titres :{" "}
              <Link href="/tableau-de-bord#bilan" className="font-medium text-gold-text hover:underline">
                voir mon tableau de bord
              </Link>
              .
            </p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border bg-card p-6 sm:p-8" aria-labelledby="chiffres">
        <h2 id="chiffres" className="text-base font-semibold">
          Les chiffres du bilan
        </h2>
        <div className="mt-4">
          <ReportFigures data={data} />
        </div>
        <p className="mt-5 text-xs text-muted-foreground">
          {data.kind === "seance"
            ? data.provisional
              ? "Chiffres de clôture publiés par la BRVM, remplacés automatiquement par ceux du Bulletin Officiel de la Cote dès sa publication."
              : `Source : Bulletin Officiel de la Cote n° ${data.bocNumber} de la BRVM.`
            : "Variations du mois : dernier cours du mois comparé au dernier cours du mois précédent (fractionnements d'actions pris en compte). Source : Bulletins Officiels de la Cote de la BRVM."}
        </p>
        <Disclaimer className="mt-3" />
      </section>

      {unusual && (
        <section className="rounded-2xl border bg-card p-6 sm:p-8" aria-labelledby="hors-ordinaire">
          <h2 id="hors-ordinaire" className="text-base font-semibold">
            Hors de l&apos;ordinaire
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Les actions dont la séance tranche avec leurs habitudes.</p>
          <div className="mt-4">
            <UnusualMoves moves={unusual.moves} names={unusual.names} />
          </div>
        </section>
      )}
    </div>
  );
}
