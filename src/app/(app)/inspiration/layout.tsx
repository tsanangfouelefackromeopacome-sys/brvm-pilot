import { PageHeader } from "@/components/common/page-header";
import { InspirationSubNav } from "@/components/inspiration/sub-nav";

export default function InspirationLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="BRVM Inspiration" title="Chaque jour, un pas de plus" description="Citations, conseils, lexique et culture financière pour investir avec méthode et patience." />
      <InspirationSubNav />
      {children}
    </div>
  );
}
