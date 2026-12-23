import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { BackButton } from "@/components/layout/back-button";
import { getSessionUserId } from "@/lib/auth/session";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const current = await getSessionUserId();
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader isAuthenticated={Boolean(current)} />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8 empty:hidden">
          <BackButton home="/" />
        </div>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
