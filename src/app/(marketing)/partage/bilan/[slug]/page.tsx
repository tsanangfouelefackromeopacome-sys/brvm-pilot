import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { ReportDetails, reportImageAlt } from "@/components/market/report-content";
import { SharePage } from "@/components/inspiration/share-page";
import { REPORT_IMAGE_HEIGHT, REPORT_IMAGE_WIDTH, reportHeadline, reportImagePath, reportNotificationBody, reportSharePath, type ReportData } from "@/lib/market/reports";
import { siteUrl } from "@/lib/site";
import { getPublishedReport } from "@/server/queries/reports";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const report = await getPublishedReport((await params).slug);
  if (!report) return { title: "Bilan introuvable" };
  const data = report.data as unknown as ReportData;
  const description = reportNotificationBody(data).replace(/ Touchez pour voir l'image du bilan\.$/, "");
  // Aperçu du lien (WhatsApp, Facebook…) : l'image du bilan
  const image = { url: siteUrl(reportImagePath(report)), width: REPORT_IMAGE_WIDTH, height: REPORT_IMAGE_HEIGHT, alt: reportImageAlt(data, report.title) };
  return {
    title: report.title,
    description,
    alternates: { canonical: siteUrl(reportSharePath(report.slug)) },
    openGraph: { title: `${report.title} · BRVM PILOT`, description, type: "article", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

/** Page publique d'un bilan du marché (lien partagé) : l'image, le résumé et l'invitation à rejoindre BRVM PILOT. */
export default async function SharedReportPage({ params }: { params: Params }) {
  const report = await getPublishedReport((await params).slug);
  if (!report) notFound();
  const data = report.data as unknown as ReportData;
  return (
    <SharePage
      wide
      eyebrow={report.kind === "seance" ? "Bilan de la séance" : "Bilan du mois"}
      tagline="Chaque soir, le bilan de la séance en image ; chaque mois, le top et le flop de la BRVM, avec les faits marquants."
    >
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée par le serveur */}
        <img
          src={reportImagePath(report)}
          width={REPORT_IMAGE_WIDTH}
          height={REPORT_IMAGE_HEIGHT}
          alt={reportImageAlt(data, report.title)}
          className="h-auto w-full rounded-2xl border bg-black shadow-xl"
        />
        <div>
          <h1 className="text-2xl leading-snug font-semibold tracking-tight">{report.title}</h1>
          <p className="mt-3 text-[15px] font-medium text-foreground/90">{reportHeadline(data)}</p>
          {report.provisional && <p className="mt-1 text-sm text-muted-foreground">Chiffres de clôture provisoires, confirmés ensuite par le Bulletin Officiel de la Cote.</p>}
          <ReportDetails text={report.summary} className="mt-5" />
          <p className="mt-5 text-sm text-muted-foreground">
            Retrouvez les cours de toutes les valeurs, votre portefeuille et l&apos;Académie dans{" "}
            <Link href="/inscription" className="font-medium text-gold-text hover:underline">
              BRVM PILOT
            </Link>
            .
          </p>
          <Disclaimer className="mt-4" />
        </div>
      </div>
    </SharePage>
  );
}
