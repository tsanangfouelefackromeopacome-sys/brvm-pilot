import type { Metadata } from "next";
import { EbookPromo } from "@/components/commerce/ebook-promo";
import { GlossaryList } from "@/components/inspiration/glossary-list";
import { siteUrl } from "@/lib/site";
import { EBOOK_SLUG, getProduct } from "@/server/queries/commerce";
import { getFavoriteIds, getGlossary } from "@/server/queries/content";

export const metadata: Metadata = { title: "Lexique" };

export default async function LexiconPage() {
  const [terms, favs, ebook] = await Promise.all([getGlossary(), getFavoriteIds("glossary_term"), getProduct(EBOOK_SLUG)]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {terms.length} termes essentiels de la bourse, expliqués simplement avec un exemple et leur application à la BRVM.
      </p>
      <GlossaryList terms={terms} favoriteIds={[...favs]} siteUrl={siteUrl()} ebookPromo={<EbookPromo price={ebook?.price_fcfa} context="lexique" />} />
    </div>
  );
}
