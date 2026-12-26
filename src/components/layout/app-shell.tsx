import { Bell } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Disclaimer } from "@/components/common/disclaimer";
import { InstallAppButton } from "@/components/pwa/install-app";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BackButton } from "./back-button";
import { MobileTabBar } from "./mobile-nav";
import { SidebarNav } from "./sidebar-nav";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function AppShell({
  children,
  name,
  email,
  role,
  unreadCount,
}: {
  children: React.ReactNode;
  name: string;
  email: string;
  role: string;
  unreadCount: number;
}) {
  const isAdmin = role === "administrateur";
  return (
    <div className="min-h-dvh bg-background">
      {/* Barre latérale (bureau) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo href="/tableau-de-bord" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav isAdmin={isAdmin} />
        </div>
        <div className="border-t px-5 py-4">
          <Disclaimer />
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Barre supérieure */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="lg:hidden">
            <Logo href="/tableau-de-bord" compact />
          </div>
          <p className="hidden text-sm text-muted-foreground lg:block">
            Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.
          </p>
          <div className="ml-auto flex items-center gap-1">
            <InstallAppButton variant="icone" />
            <Link
              href="/notifications"
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")}
            >
              <Bell className="size-[18px]" aria-hidden />
              <span className="sr-only">Notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-semibold text-primary-foreground">
                  {unreadCount > 9 ? "9+" : unreadCount}
                  <span className="sr-only"> non lues</span>
                </span>
              )}
            </Link>
            <ThemeToggle />
            <UserMenu name={name} email={email} role={role} />
          </div>
        </header>

        <main id="contenu" className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">
          <BackButton home="/tableau-de-bord" className="mb-3" />
          {children}
        </main>
      </div>

      <MobileTabBar isAdmin={isAdmin} />
    </div>
  );
}
