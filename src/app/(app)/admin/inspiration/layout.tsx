import { SubNav } from "@/components/common/sub-nav";
import { INSPIRATION_ADMIN_NAV } from "@/lib/admin-nav";

export default function InspirationAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <SubNav items={INSPIRATION_ADMIN_NAV} label="Contenus Inspiration" variant="pills" />
      {children}
    </div>
  );
}
