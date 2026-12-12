import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { SharePage } from "@/components/inspiration/share-page";
import { displayAuthor } from "@/lib/content/constants";
import { quoteCardPath } from "@/lib/content/founder";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<{ id: string }>;

const getQuote = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("quotes")
    .select("id, text, author_name, author_verified, source_label, is_published, updated_at")
    .eq("id", id)
    .eq("is_published", true)
    .maybeSingle();
  return data;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const quote = await getQuote((await params).id);
  if (!quote) return { title: "Citation introuvable" };
  const author = displayAuthor(quote);
  const description = `« ${quote.text} »${author ? ` — ${author}` : ""}`;
  // Aperçu du lien (WhatsApp, Facebook…) : l'image de la citation
  const image = { url: siteUrl(quoteCardPath(quote)), width: 1080, height: 1080, alt: description };
  return {
    title: "Citation du jour",
    description,
    openGraph: { title: "Citation du jour · BRVM PILOT", description, type: "article", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default async function SharedQuotePage({ params }: { params: Params }) {
  const quote = await getQuote((await params).id);
  if (!quote) notFound();
  const author = displayAuthor(quote);
  return (
    <SharePage eyebrow="Citation du jour">
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée par le serveur */}
        <img
          src={quoteCardPath(quote)}
          width={1080}
          height={1080}
          alt={`Image de la citation : « ${quote.text} »${author ? ` — ${author}` : ""}`}
          className="mb-6 h-auto w-full rounded-2xl border bg-black"
        />
        <blockquote className="text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">« {quote.text} »</blockquote>
        <figcaption className="mt-4">
          <QuoteSignature quote={quote} emptyLabel="BRVM PILOT" />
        </figcaption>
      </figure>
    </SharePage>
  );
}
