import { cn } from "@/lib/utils";

/**
 * Zone défilante accessible au clavier : un tableau large ou long peut être
 * parcouru avec les flèches après avoir reçu le focus (Tab), et les lecteurs
 * d'écran annoncent son nom.
 */
export function ScrollRegion({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn("rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring/60", className)}
    >
      {children}
    </div>
  );
}
