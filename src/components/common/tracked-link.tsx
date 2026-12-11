"use client";

import { ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { trackEventAction } from "@/server/actions/events";
import { cn } from "@/lib/utils";

type EventType = "clic_ebook" | "clic_abonnement" | "clic_accompagnement";

/**
 * Lien externe (paiement chez un prestataire) avec suivi du clic.
 * Aucun paiement n'est simulé : l'utilisateur est redirigé vers la boutique.
 */
export function TrackedExternalLink({
  href,
  eventType,
  entityId,
  children,
  className,
  size = "lg",
  variant = "default",
}: {
  href: string;
  eventType: EventType;
  entityId?: string;
  children: React.ReactNode;
  className?: string;
  size?: "default" | "lg" | "sm";
  variant?: "default" | "outline" | "secondary";
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        void trackEventAction({ eventType, entityType: "produit", entityId });
      }}
      className={cn(buttonVariants({ size, variant }), className)}
    >
      {children}
      <ExternalLink className="size-3.5 opacity-70" aria-hidden />
      <span className="sr-only">(ouvre la boutique dans un nouvel onglet)</span>
    </a>
  );
}
