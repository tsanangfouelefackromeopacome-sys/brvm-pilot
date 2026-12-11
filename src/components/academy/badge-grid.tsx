import { Award } from "lucide-react";
import type { Badge as AcademyBadge } from "@/lib/academy/badges";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./progress-bar";

export function BadgeGrid({ badges }: { badges: AcademyBadge[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {badges.map((b) => (
        <li
          key={b.code}
          data-earned={b.earned}
          className={cn("flex flex-col items-center rounded-xl border p-3 text-center", b.earned ? "border-gold/40 bg-gold-soft" : "bg-card")}
        >
          <span
            className={cn(
              "flex size-10 items-center justify-center rounded-full",
              b.earned ? "bg-gold text-[#101114]" : "bg-muted text-muted-foreground",
            )}
          >
            <Award className="size-5" aria-hidden />
          </span>
          <p className={cn("mt-2 text-xs font-semibold", !b.earned && "text-muted-foreground")}>{b.label}</p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{b.description}</p>
          {!b.earned && <ProgressBar className="mt-2" value={b.progress} label={`Progression vers le badge ${b.label}`} />}
          <span className="sr-only">{b.earned ? "Badge obtenu" : `Progression : ${b.progress} %`}</span>
        </li>
      ))}
    </ul>
  );
}
