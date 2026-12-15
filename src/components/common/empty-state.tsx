import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  headingLevel = 2,
}: {
  icon: LucideIcon;
  title: string;
  /**
   * Niveau du titre : 2 par défaut (l'état vide suit souvent directement le titre de la page,
   * et un h2 reste correct dans une section titrée en h2) ; 3 dans une sous-section.
   */
  headingLevel?: 2 | 3;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center", className)}>
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-gold-soft">
        <Icon className="size-5 text-gold-text" aria-hidden />
      </div>
      <Heading className="text-base font-medium">{title}</Heading>
      {description && <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
