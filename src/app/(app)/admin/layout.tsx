import { SubNav } from "@/components/common/sub-nav";
import { PageHeader } from "@/components/common/page-header";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { requireAdmin } from "@/lib/auth/session";

/** Toutes les pages /admin exigent le rôle administrateur (vérifié ici, dans les actions et en base via RLS). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Espace administrateur" description="Gestion des contenus, des comptes et des données de la plateforme." />
      <SubNav items={ADMIN_NAV} label="Sections de l'administration" />
      {children}
    </div>
  );
}
