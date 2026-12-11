import { SubNav } from "@/components/common/sub-nav";
import { PageHeader } from "@/components/common/page-header";

const ITEMS = [
  { href: "/profil", label: "Profil et paramètres", exact: true },
  { href: "/profil/abonnement", label: "Abonnement" },
] as const;

export default function ProfilLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader eyebrow="Compte" title="Mon compte" />
      <SubNav items={ITEMS} label="Sections du compte" />
      {children}
    </div>
  );
}
