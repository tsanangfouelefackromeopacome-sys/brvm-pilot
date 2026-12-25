import Link from "next/link";
import { cn } from "@/lib/utils";
import { LOGO_BOLT_PATH, LOGO_GOLD, LOGO_O_PATH, LOGO_VIEWBOX } from "./logo-paths";

/**
 * Emblème BRVM PILOT : le « O » doré traversé d'un éclair.
 * L'éclair prend la couleur du texte : noir en thème clair, blanc en thème sombre.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox={LOGO_VIEWBOX} aria-hidden="true" className={cn("size-8 shrink-0 text-foreground", className)}>
      <path fill={LOGO_GOLD} d={LOGO_O_PATH} />
      <path fill="currentColor" d={LOGO_BOLT_PATH} />
    </svg>
  );
}

export function Logo({ href = "/", className, compact = false }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} aria-label="BRVM PILOT — accueil">
      <LogoMark />
      {!compact && (
        <span className="text-[15px] font-semibold tracking-[0.14em] whitespace-nowrap">
          BRVM <span className="text-gold-text">PILOT</span>
        </span>
      )}
    </Link>
  );
}
