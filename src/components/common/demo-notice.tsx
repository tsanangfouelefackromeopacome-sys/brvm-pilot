import { FlaskConical } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Badge compact « Données de démonstration » */
export function DemoBadge({ className, label = "Démo" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[11px] font-medium text-gold-text",
        className,
      )}
    >
      <FlaskConical className="size-3" aria-hidden />
      <span title="Données de démonstration — fictives">{label}</span>
    </span>
  );
}

/** Bandeau explicite rappelant que les cours affichés sont fictifs, avec la date de dernière actualisation. */
export function DemoDataNotice({
  lastSyncAt,
  sourceName,
  isDemo = true,
  className,
}: {
  lastSyncAt: string | null;
  sourceName?: string;
  isDemo?: boolean;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={cn(
        "flex flex-col gap-1 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between",
        isDemo ? "border-gold/30 bg-gold-soft" : "bg-card",
        className,
      )}
    >
      <p className="flex items-start gap-2 text-foreground/90">
        {isDemo && <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-gold-text" aria-hidden />}
        {isDemo ? (
          <span>
            <strong className="font-medium">Données de démonstration — cours fictifs.</strong> Ils ne reflètent aucune
            séance réelle de la BRVM et ne doivent pas servir à une décision d&apos;investissement.
          </span>
        ) : (
          <span>Source : {sourceName}</span>
        )}
      </p>
      <p className="shrink-0 text-muted-foreground sm:pl-4">
        Dernière actualisation : <span className="tabular">{formatDateTime(lastSyncAt)}</span>
      </p>
    </div>
  );
}
