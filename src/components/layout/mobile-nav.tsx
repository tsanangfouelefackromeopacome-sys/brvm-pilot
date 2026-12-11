"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MOBILE_TABS, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { SidebarNav } from "./sidebar-nav";

/** Barre d'onglets fixée en bas de l'écran sur mobile. */
export function MobileTabBar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <nav
        aria-label="Navigation mobile"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_TABS.map((tab) => {
            const active = isActivePath(pathname, tab.href);
            const Icon = tab.icon;
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors",
                    active ? "text-gold-text" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" />
                  {tab.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground"
              aria-label="Ouvrir le menu complet"
            >
              <Menu className="size-5" />
              Menu
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[82%] overflow-y-auto p-0">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle render={<div />}>
              <Logo href="/tableau-de-bord" />
            </SheetTitle>
          </SheetHeader>
          <div className="px-3 pb-8">
            <SidebarNav isAdmin={isAdmin} onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
