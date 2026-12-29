import { BellRing, Bot, Calculator, ChartCandlestick, ChartNoAxesColumn, Coins, Dumbbell, GraduationCap, LayoutDashboard, Newspaper, Sparkles, Wallet } from "lucide-react";
import { SectionHeading } from "./section-heading";

const FEATURES = [
  { icon: LayoutDashboard, title: "Tableau de bord", text: "Valeur du portefeuille, plus-values, dividendes, bilan de la dernière séance et progression d'apprentissage sur un seul écran." },
  { icon: ChartCandlestick, title: "Marché BRVM", text: "Cours officiels du Bulletin Officiel de la Cote et une fiche par société : graphique en courbe ou en chandeliers, dividendes, comptes annuels, rapports et avis des membres." },
  { icon: Calculator, title: "Outils et calculateurs", text: "Frais des SGI, fourchette de cours, comparaison d'actions, « Si j'avais investi… », intérêts composés, classement et carte du marché." },
  { icon: Wallet, title: "Portefeuille", text: "Achats et ventes, prix moyen pondéré, plus-values et espèces disponibles, frais inclus. Le relevé de votre SGI peut être lu par l'IA." },
  { icon: Coins, title: "Suivi des dividendes", text: "Calendrier des détachements et paiements, ajout à votre agenda, revenus estimés et perçus, rendement net par secteur." },
  { icon: ChartNoAxesColumn, title: "Bilans du marché", text: "Chaque soir le bilan de la séance, chaque mois celui du mois : chiffres officiels, valeurs hors de l'ordinaire et image à partager." },
  { icon: Dumbbell, title: "Mode Entraînement", text: "Achetez et vendez de vraies actions avec de l'argent fictif, au cours officiel et avec les frais réels d'une SGI." },
  { icon: BellRing, title: "Alertes et notifications", text: "Seuils de cours, dividendes de vos titres et publications des sociétés que vous suivez, jusque sur votre téléphone." },
  { icon: Sparkles, title: "BRVM Inspiration", text: "Une citation, un conseil, un terme du lexique chaque jour, selon un calendrier éditorial hebdomadaire." },
  { icon: GraduationCap, title: "Académie", text: "Trois niveaux de parcours, des leçons courtes et des quiz pour bâtir une vraie culture financière." },
  { icon: Bot, title: "Assistant PILOT IA", text: "Posez vos questions : réponses pédagogiques, distinction entre faits et hypothèses, jamais de promesse de gain." },
  { icon: Newspaper, title: "Actualités", text: "Communiqués de la BRVM et de l'AMF-UMOA et rapports des sociétés, collectés automatiquement et toujours reliés à la source." },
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
