import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/utils";

/** Emblème BRVM PILOT : une boussole stylisée orientée vers la croissance. */
export function LogoMark({ className }: { className?: string }) {
  // Identifiant unique : un dégradé défini dans un élément masqué (display:none) ne serait pas rendu ailleurs.
  const gradientId = `bp-gold-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F0D79B" />
          <stop offset="55%" stopColor="#D4AF65" />
          <stop offset="100%" stopColor="#A8843F" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#101114" stroke={`url(#${gradientId})`} strokeWidth="1.5" />
      <path d="M9 21.5 14 16l3.2 3.2L23.5 11" fill="none" stroke={`url(#${gradientId})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 10.5h4.8v4.8" fill="none" stroke={`url(#${gradientId})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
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
