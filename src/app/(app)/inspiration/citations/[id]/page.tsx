import type { Metadata } from "next";
import { ArrowLeft, Quote as QuoteIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentActions } from "@/components/inspiration/content-actions";
import { QuoteCardActions } from "@/components/inspiration/quote-card-actions";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { VideoLink } from "@/components/inspiration/video-link";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { QUOTE_CATEGORY_LABEL, displayAuthor } from "@/lib/content/constants";
import { quoteCardPath } from "@/lib/content/founder";
import { cardFileName } from "@/lib/content/quote-card-layout";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { getFavoriteIds, resolveVideos } from "@/server/queries/content";

export const metadata: Metadata = { title: "Citation" };

type Params = Promise<{ id: string }>;

/**
 * Page d'une citation (ouverte depuis la notification du matin) : le texte, l'image
 * à télécharger ou partager, et la vidéo associée.
 */
export default async function QuotePage({ params }: { params: Params }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // Lecture soumise aux règles d'accès : citations publiées (aperçu des autres réservé à l'administrateur)
  const { data: quote } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
  if (!quote) notFound();
  const [favorites, videoFor] = await Promise.all([getFavoriteIds("quote"), resolveVideos([quote.video_id])]);
  const author = displayAuthor(quote);
  const imagePath = quoteCardPath(quote);
  const fileName = cardFileName(quote.text);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link data-back-link href="/inspiration" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> BRVM Inspiration
      </Link>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <a href={imagePath} target="_blank" rel="noopener" className="block overflow-hidden rounded-2xl border bg-black shadow-xl" title="Ouvrir l'image en grand">
            {/* eslint-disable-next-line @next/next/no-img-element -- image générée par le serveur, déjà au bon format */}
            <img src={imagePath} width={1080} height={1080} alt={`Image de la citation : « ${quote.text} »${author ? ` — ${author}` : ""}`} className="h-auto w-full" />
          </a>
          <VideoLink video={videoFor(quote.video_id, { fallback: true })} />
        </div>

        <section className="rounded-2xl border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-gold-text uppercase">
              <QuoteIcon className="size-4" aria-hidden /> Citation · {QUOTE_CATEGORY_LABEL[quote.category] ?? quote.category}
            </p>
            {!quote.is_published && <Badge variant="outline">Non publiée : aperçu administrateur</Badge>}
          </div>
          <blockquote className="mt-5 text-2xl leading-snug font-semibold tracking-tight sm:text-[26px]">« {quote.text} »</blockquote>
          <QuoteSignature quote={quote} className="mt-5" />

          <div className="mt-7 border-t pt-5">
            <h2 className="text-sm font-semibold">Partager l&apos;image</h2>
            <p className="mt-1 text-sm text-muted-foreground">Pour vos statuts WhatsApp, vos groupes et votre communauté.</p>
            <QuoteCardActions className="mt-3" quoteId={quote.id} imagePath={imagePath} downloadPath={quoteCardPath(quote, true)} fileName={fileName} />
          </div>

          <div className="mt-6 border-t pt-5">
            <h2 className="text-sm font-semibold">Partager le texte</h2>
            <ContentActions
              className="mt-3"
              entityType="quote"
              entityId={quote.id}
              text={`« ${quote.text} »${author ? ` — ${author}` : ""}`}
              shareUrl={siteUrl(`/partage/citation/${quote.id}`)}
              isFavorite={favorites.has(quote.id)}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
