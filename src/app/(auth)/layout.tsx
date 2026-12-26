import { Logo } from "@/components/brand/logo";
import { Disclaimer } from "@/components/common/disclaimer";
import { BackButton } from "@/components/layout/back-button";
import { InstallAppButton } from "@/components/pwa/install-app";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside aria-label="Présentation de BRVM PILOT" className="relative hidden overflow-hidden border-r bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="hero-glow absolute inset-0" aria-hidden />
        <div className="grid-pattern absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" aria-hidden />
        <Logo className="relative" />
        <div className="relative max-w-md">
          <p className="text-3xl leading-tight font-semibold tracking-tight">
            Investissez avec <span className="gold-gradient-text">connaissance</span>. Construisez avec{" "}
            <span className="gold-gradient-text">stratégie</span>.
          </p>
          <p className="mt-4 text-muted-foreground">
            Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.
          </p>
        </div>
        <Disclaimer className="relative max-w-md" />
      </aside>
      <main id="contenu" className="flex flex-col px-4 py-8 sm:px-8">
        <div className="mb-6 flex items-center justify-between gap-3 lg:mb-0">
          <BackButton home="/" />
          <Logo className="lg:hidden" />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">{children}</div>
        <div className="mx-auto mt-8 flex w-full max-w-sm justify-center empty:hidden">
          <InstallAppButton variant="lien" label="Installer l'application BRVM PILOT" />
        </div>
      </main>
    </div>
  );
}
