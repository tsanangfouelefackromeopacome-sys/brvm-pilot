import { ChevronRight } from "lucide-react";
import { SectionHeading } from "./section-heading";

export const LANDING_FAQ = [
  {
    q: "BRVM PILOT permet-il d'acheter des actions ?",
    a: "Non. BRVM PILOT est une plateforme éducative et un outil de suivi. Les ordres d'achat et de vente se passent auprès d'une SGI agréée. Vous pouvez ensuite enregistrer vos opérations dans votre portefeuille BRVM PILOT pour suivre vos résultats.",
  },
  {
    q: "Les cours affichés sont-ils réels ?",
    a: "Tant qu'aucune source officielle ou licenciée n'est connectée, les cours affichés sont des données de démonstration fictives, clairement signalées. L'application est conçue pour se brancher sur un flux officiel dès qu'un accord de diffusion est en place.",
  },
  {
    q: "Mes données de portefeuille sont-elles privées ?",
    a: "Oui. Chaque utilisateur ne peut consulter que ses propres transactions : cette règle est appliquée directement dans la base de données. L'assistant IA n'accède à votre portefeuille que si vous l'avez explicitement autorisé.",
  },
  {
    q: "L'assistant PILOT IA donne-t-il des conseils d'investissement ?",
    a: "Non. Il explique des notions, illustre des calculs et vous aide à structurer votre réflexion. Il ne fournit pas de conseil personnalisé, ne promet aucun rendement et vous rappelle de vérifier toute information auprès de sources officielles.",
  },
  {
    q: "Je vis au Cameroun : puis-je utiliser BRVM PILOT ?",
    a: "Oui, l'application est accessible à tous. Pour investir à la BRVM depuis un pays hors UEMOA, renseignez-vous auprès d'une SGI sur les conditions d'ouverture de compte pour les non-résidents et sur la réglementation des changes applicable.",
  },
  {
    q: "Combien coûte BRVM PILOT ?",
    a: "Le plan Gratuit permet de découvrir l'essentiel, sans limite de durée. L'achat de l'e-book « La BRVM pour les Nuls » (5 000 FCFA) débloque Premium pendant 12 mois : toute l'Académie et les fonctionnalités avancées. L'Accompagnement (30 000 FCFA) ajoute un suivi personnalisé avec le fondateur. Chaque accès se renouvelle par un nouvel achat, qui s'ajoute à la durée restante.",
  },
];

export function Faq({ items = LANDING_FAQ }: { items?: { q: string; a: string }[] }) {
  return (
    <section id="faq" className="scroll-mt-20 border-t py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Questions fréquentes" title="Vous vous posez des questions ?" />
        <div className="mt-10 divide-y rounded-2xl border bg-card">
          {items.map((item) => (
            <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {item.q}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
