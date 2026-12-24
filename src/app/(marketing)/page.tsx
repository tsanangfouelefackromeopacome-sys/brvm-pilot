import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AcademyTeaser } from "@/components/marketing/academy-teaser";
import { AiTeaser } from "@/components/marketing/ai-teaser";
import { BrvmPresentation } from "@/components/marketing/brvm-presentation";
import { EbookTeaser } from "@/components/marketing/ebook-teaser";
import { Faq } from "@/components/marketing/faq";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { InspirationTeaser } from "@/components/marketing/inspiration-teaser";
import { MarketOverview } from "@/components/marketing/market-overview";
import { PricingGrid } from "@/components/marketing/pricing";
import { SectionHeading } from "@/components/marketing/section-heading";
import { VideoPresentation } from "@/components/marketing/video-presentation";
import { JsonLd } from "@/components/seo/json-ld";
import { siteUrl } from "@/lib/site";
import { getIndices, getLatestMarketSession, getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";
import { getQuoteOfTheDay, resolveVideos } from "@/server/queries/content";
import { EBOOK_SLUG, getPlans, getProduct } from "@/server/queries/commerce";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Identité du site pour les moteurs de recherche (nom, logo, langue). */
function structuredData() {
  const url = siteUrl();
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${url}/#organisation`,
      name: "BRVM PILOT",
      url,
      logo: `${url}/apple-icon.png`,
      description: "Plateforme éducative pour comprendre la BRVM, suivre ses investissements et développer sa culture financière.",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${url}/#site`,
      name: "BRVM PILOT",
      url,
      inLanguage: "fr",
      publisher: { "@id": `${url}/#organisation` },
    },
  ];
}

export default async function HomePage() {
  const [indices, quotes, source, quote, plans, ebook, session] = await Promise.all([
    getIndices(),
    getLatestQuotes(),
    getMarketSourceStatus(),
    getQuoteOfTheDay(),
    getPlans(),
    getProduct(EBOOK_SLUG),
    getLatestMarketSession(),
  ]);

  const videoFor = await resolveVideos([quote?.video_id]);

  return (
    <>
      <JsonLd data={structuredData()} />
      <Hero />
      <VideoPresentation />
      <BrvmPresentation />
      <MarketOverview indices={indices} quotes={quotes} lastSyncAt={source?.lastSyncAt ?? null} sourceName={source?.name} session={session} />
      <Features />
      <InspirationTeaser quote={quote} video={quote ? videoFor(quote.video_id, { fallback: true }) : null} />
      <AcademyTeaser />
      <AiTeaser />
      <EbookTeaser price={ebook?.price_fcfa ?? null} compareAt={ebook?.compare_at_price_fcfa ?? null} />
      <section className="border-t py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="Tarifs" title="Commencez gratuitement, évoluez à votre rythme" />
          <div className="mt-12">
            <PricingGrid plans={plans} />
          </div>
        </div>
      </section>
      <Faq />
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Prêt à investir avec <span className="gold-gradient-text">connaissance</span> ?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Créez votre compte gratuit et commencez votre parcours dès aujourd&apos;hui.
          </p>
          <Link href="/inscription" className={buttonVariants({ size: "lg", className: "mt-8 h-11 px-6" })}>
            Créer mon compte <ArrowRight />
          </Link>
        </div>
      </section>
    </>
  );
}
