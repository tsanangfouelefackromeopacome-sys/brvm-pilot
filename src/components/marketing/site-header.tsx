"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { InstallAppButton } from "@/components/pwa/install-app";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#fonctionnalites", label: "Fonctionnalités" },
  { href: "/#inspiration", label: "Inspiration" },
  { href: "/#academie", label: "Académie" },
  { href: "/ebook", label: "Ebook" },
  { href: "/tarifs", label: "Tarifs" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:border-border">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Navigation du site" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <ThemeToggle />
          <InstallAppButton variant="icone" className="hidden lg:inline-flex" />
          {isAuthenticated ? (
            <Link href="/tableau-de-bord" className={buttonVariants({ size: "lg", className: "px-4" })}>
              <span className="sm:hidden">Mon espace</span>
              <span className="hidden sm:inline">Mon tableau de bord</span>
            </Link>
          ) : (
            <>
              <Link href="/connexion" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "hidden sm:inline-flex")}>
                Se connecter
              </Link>
              <Link href="/inscription" className={buttonVariants({ size: "lg", className: "px-4" })}>
                <span className="sm:hidden">S&apos;inscrire</span>
                <span className="hidden sm:inline">Créer mon compte</span>
              </Link>
            </>
          )}
          <button
            type="button"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "lg:hidden")}
            onClick={() => setOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-[80%]">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <nav className="flex flex-col gap-1 px-4" aria-label="Navigation mobile du site">
            <InstallAppButton variant="menu" />
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-base hover:bg-muted">
                {l.label}
              </Link>
            ))}
            {!isAuthenticated && (
              <Link href="/connexion" onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-base hover:bg-muted">
                Se connecter
              </Link>
            )}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
