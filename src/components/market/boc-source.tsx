import { ExternalLink } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { MarketSession } from "@/lib/market/types";
import { cn } from "@/lib/utils";

/** Mention de la source officielle : Bulletin Officiel de la Cote publié par la BRVM, avec lien vers le PDF. */
export function BocSource({ session, className }: { session: MarketSession; className?: string }) {
  const title = `Bulletin Officiel de la Cote${session.bocNumber ? ` n° ${session.bocNumber}` : ""} du ${formatDate(session.sessionDate)}`;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Source : BRVM —{" "}
      {session.sourceUrl ? (
        <a href={session.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
          {title}
          <ExternalLink className="ml-0.5 inline size-3 align-[-2px]" aria-hidden />
          <span className="sr-only">(PDF, nouvel onglet)</span>
        </a>
      ) : (
        title
      )}{" "}
      · Cours de clôture, pas de temps réel
    </p>
  );
}
