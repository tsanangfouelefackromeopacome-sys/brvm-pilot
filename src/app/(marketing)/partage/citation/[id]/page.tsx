import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SharePage } from "@/components/inspiration/share-page";
import { displayAuthor } from "@/lib/content/constants";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<{ id: string }>;

const getQuote = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("quotes").select("id, text, author_name, author_verified, source_label, is_published").eq("id", id).eq("is_published", true).maybeSingle();
  return data;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const quote = await getQuote((await params).id);
  if (!quote) return { title: "Citation introuvable" };
  const author = displayAuthor(quote);
  return {
    title: "Citation du jour",
    description: `« ${quote.text} »${author ? ` — ${author}` : ""}`,
    openGraph: { title: "Citation du jour · BRVM PILOT", description: quote.text, type: "article" },
  };
}

export default async function SharedQuotePage({ params }: { params: Params }) {
  const quote = await getQuote((await params).id);
  if (!quote) notFound();
  const author = displayAuthor(quote);
  return (
    <SharePage eyebrow="Citation du jour">
      <figure>
        <blockquote className="text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">« {quote.text} »</blockquote>
        <figcaption className="mt-4 text-sm text-muted-foreground">
          — {author ?? "BRVM PILOT"}
          {author && quote.source_label && <span className="block text-xs">Source : {quote.source_label}</span>}
        </figcaption>
      </figure>
    </SharePage>
  );
}
