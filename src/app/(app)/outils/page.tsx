import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { PageHeader } from "@/components/common/page-header";
import { TOOLS, type ToolEntry } from "@/lib/tools/catalog";

export const metadata: Metadata = { title: "Outils" };

export default function ToolsPage() {
  const calculators = TOOLS.filter((t) => t.group === "calcul");
  const market = TOOLS.filter((t) => t.group === "marche");
  const reference = TOOLS.filter((t) => t.group === "reference");
  return (
    <div className="space-y-8">
      <PageHeader
        title="Outils"
        description="Des simulateurs aux formules expliquées et des outils construits uniquement sur les chiffres officiels du Bulletin Officiel de la Cote de la BRVM."
      />

      <ToolGroup title="Simulateurs" description="Vous saisissez vos propres chiffres : rien n'est enregistré, tout est calculé sur votre appareil." tools={calculators} />
      <ToolGroup title="Données du marché" description="Calculés à partir des bulletins officiels de la BRVM importés chaque jour de bourse." tools={market} />
      <ToolGroup
        title="Références officielles"
        description="Les textes publiés par l'AMF-UMOA et la BRVM, repris avec leur source et vérifiés chaque semaine."
        tools={reference}
      />

      <p className="rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground">
        Les outils qui demandent plusieurs années d&apos;historique (rendement de la BRVM sur longue période, indice avec dividendes réinvestis
        année par année, calendrier des coupons obligataires) seront ajoutés lorsque ces données officielles seront disponibles dans l&apos;application,
        afin de ne jamais afficher de chiffres approximatifs.
      </p>
      <Disclaimer />
    </div>
  );
}

function ToolGroup({ title, description, tools }: { title: string; description: string; tools: ToolEntry[] }) {
  return (
    <section aria-labelledby={`groupe-${title}`} className="space-y-3">
      <div>
        <h2 id={`groupe-${title}`} className="text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tools.map((t) => {
          const Icon = t.icon;
          return (
            <li key={t.slug}>
              <Link
                href={`/outils/${t.slug}`}
                className="group flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:border-gold/60 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-gold-soft text-gold-text">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="font-medium">{t.title}</span>
                <span className="flex-1 text-sm text-muted-foreground">{t.description}</span>
                <span className="inline-flex items-center gap-1 text-sm font-medium text-gold-text">
                  Ouvrir l&apos;outil
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
