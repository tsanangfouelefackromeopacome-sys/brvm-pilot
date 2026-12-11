import { Bot, ChartCandlestick, Coins, GraduationCap, LayoutDashboard, Newspaper, Sparkles, Wallet } from "lucide-react";
import { SectionHeading } from "./section-heading";

const FEATURES = [
  { icon: LayoutDashboard, title: "Tableau de bord", text: "Valeur du portefeuille, plus-values, dividendes et progression d'apprentissage réunis sur un seul écran." },
  { icon: ChartCandlestick, title: "Marché BRVM", text: "Sociétés, secteurs, historiques de cours, dividendes passés et publications : une fiche claire par société." },
  { icon: Wallet, title: "Portefeuille", text: "Saisissez vos achats et ventes : prix moyen pondéré, plus-values réalisées et latentes calculés automatiquement, frais inclus." },
  { icon: Coins, title: "Suivi des dividendes", text: "Calendrier, revenus estimés, dividendes perçus et rendements historiques, estimés et réels bien distingués." },
  { icon: Sparkles, title: "BRVM Inspiration", text: "Une citation, un conseil, un terme du lexique chaque jour, selon un calendrier éditorial hebdomadaire." },
  { icon: GraduationCap, title: "Académie", text: "Des parcours progressifs, des leçons courtes et des quiz pour bâtir une vraie culture financière." },
  { icon: Bot, title: "Assistant PILOT IA", text: "Posez vos questions : réponses pédagogiques, distinction entre faits et hypothèses, jamais de promesse de gain." },
  { icon: Newspaper, title: "Actualités", text: "Résumés d'actualités classés par thème, toujours accompagnés d'un lien vers la source originale." },
];

export function Features() {
  return (
    <section id="fonctionnalites" className="scroll-mt-20 border-t py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Fonctionnalités"
          title="Tout ce qu'il faut pour investir en connaissance de cause"
          description="Un seul espace pour apprendre, suivre et comprendre vos investissements à la BRVM."
        />
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-card p-6 transition-colors hover:bg-muted/40">
              <Icon className="size-5 text-gold-text" />
              <h3 className="mt-4 font-medium">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
