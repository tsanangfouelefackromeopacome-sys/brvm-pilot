import Image from "next/image";
import { displayAuthor } from "@/lib/content/constants";
import { FOUNDER, isFounderQuote } from "@/lib/content/founder";
import { cn } from "@/lib/utils";

type Attributed = { author_name: string | null; author_verified: boolean; source_label: string };

/**
 * Signature d'une citation : photo, nom et pseudonyme pour les citations du
 * fondateur ; nom et source pour un auteur vérifié ; sinon « Auteur non attribué ».
 */
export function QuoteSignature({ quote, size = "md", className, emptyLabel = "Auteur non attribué" }: { quote: Attributed; size?: "sm" | "md"; className?: string; emptyLabel?: string }) {
  if (isFounderQuote(quote)) {
    const px = size === "sm" ? 28 : 40;
    return (
      <div className={cn("flex items-center gap-2.5", className)}>
        <Image src={FOUNDER.avatar} alt="" width={px} height={px} className="shrink-0 rounded-full" style={{ width: px, height: px }} />
        <p className={cn("leading-tight", size === "sm" ? "text-xs" : "text-sm")}>
          <span className="font-semibold text-foreground">{FOUNDER.name}</span>
          <span className="block text-muted-foreground">{FOUNDER.handle}</span>
        </p>
      </div>
    );
  }
  const author = displayAuthor(quote);
  return (
    <p className={cn("text-muted-foreground", size === "sm" ? "text-xs" : "text-sm", className)}>
      — {author ?? emptyLabel}
      {author && quote.source_label && <span className="block text-xs">Source : {quote.source_label}</span>}
    </p>
  );
}
