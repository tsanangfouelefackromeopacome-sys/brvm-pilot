import { ExternalLink } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { MarketSession } from "@/lib/market/types";
import { cn } from "@/lib/utils";

/**
 * Mention de la source officielle : Bulletin Officiel de la Cote publié par la BRVM, avec lien vers le PDF,
 * ou, en attendant sa publication, cours provisoires des pages « Journée de cotation » de brvm.org.
 */
export function BocSource({ session, className }: { session: MarketSession; className?: string }) {
  const title = session.provisional
    ? `Journée de cotation du ${formatDate(session.sessionDate)} (brvm.org)`
    : `Bulletin Officiel de la Cote${session.bocNumber ? ` n° ${session.bocNumber}` : ""} du ${formatDate(session.sessionDate)}`;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Source : BRVM —{" "}
      {session.sourceUrl ? (
        <a href={session.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
          {title}
          <ExternalLink className="ml-0.5 inline size-3 align-[-2px]" aria-hidden />
          <span className="sr-only">{session.provisional ? "(site de la BRVM, nouvel onglet)" : "(PDF, nouvel onglet)"}</span>
        </a>
      ) : (
        title
      )}{" "}
      · Cours de clôture, pas de temps réel
      {session.provisional && " · Cours provisoires : le Bulletin Officiel de la Cote les remplacera dès sa publication (PER et variation depuis janvier complétés à ce moment)."}
    </p>
  );
}
