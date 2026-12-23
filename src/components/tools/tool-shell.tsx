import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { PageHeader } from "@/components/common/page-header";
import { toolBySlug } from "@/lib/tools/catalog";

/** En-tête commun des outils : retour à la liste, titre, description, avertissement en pied de page. */
export function ToolShell({ slug, children, description }: { slug: string; children: React.ReactNode; description?: React.ReactNode }) {
  const tool = toolBySlug(slug);
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link data-back-link href="/outils" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />
          Tous les outils
        </Link>
        <PageHeader
          eyebrow={tool?.group === "marche" ? "Données du marché" : tool?.group === "reference" ? "Références officielles" : "Simulateur"}
          title={tool?.title ?? "Outil"}
          description={description ?? tool?.description}
        />
      </div>
      {children}
      <Disclaimer className="border-t pt-4" />
    </div>
  );
}
