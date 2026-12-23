"use client";

import { ArrowLeft } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { parentPath } from "@/lib/back-navigation";
import { cn } from "@/lib/utils";

/**
 * « Retour » sur chaque page : revient à la page précédente de l'application ;
 * si la page a été ouverte directement (lien partagé, moteur de recherche), remonte
 * à la rubrique parente. Masqué sur la page d'accueil de l'espace et sur les pages
 * qui ont déjà leur propre lien de retour (attribut data-back-link).
 */
export function BackButton({ home, className }: { home: string; className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const firstPath = useRef(pathname);
  const navigated = useRef(false);

  useEffect(() => {
    if (pathname !== firstPath.current) navigated.current = true;
  }, [pathname]);

  if (pathname === home) return null;

  const goBack = () => {
    let fromSite = false;
    try {
      fromSite = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
    } catch {
      fromSite = false;
    }
    if (navigated.current || (fromSite && window.history.length > 1)) router.back();
    else router.push(parentPath(pathname, home));
  };

  return (
    <button
      type="button"
      onClick={goBack}
      className={cn(
        "-ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        // La page a déjà son propre lien de retour : un seul suffit
        "[main:has([data-back-link])_&]:hidden",
        className,
      )}
    >
      <ArrowLeft className="size-4" aria-hidden />
      Retour
    </button>
  );
}
