import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { PlanCard } from "@/components/subscription/plan-card";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUserId } from "@/lib/auth/session";
import { ACTIVATION_STEPS, purchaseLabel } from "@/lib/payments/plans";
import { cn } from "@/lib/utils";
import { getPlans } from "@/server/queries/commerce";

export const metadata: Metadata = {
  title: "Tarifs",
  alternates: { canonical: "/tarifs" },
  description: "Gratuit, Essentiel (assistant IA et vidéos BRVM), Premium avec l'e-book ou Accompagnement : choisissez la formule BRVM PILOT adaptée à votre parcours d'investisseur.",
};

const ESSENTIEL_FAQ = {
  q: "Que comprend l'offre Essentiel ?",
  a: "L'Assistant PILOT IA, qui répond à vos questions sur la BRVM en quelques secondes, et la rubrique Vidéos BRVM, qui réunit les vidéos YouTube sur la BRVM classées par thème. Vous recevez aussi le guide d'utilisation complet de l'application en PDF. L'accès dure 12 mois. Premium et l'Accompagnement incluent déjà tout l'Essentiel.",
};

const FAQ = [
  {
    q: "Puis-je utiliser BRVM PILOT gratuitement ?",
    a: "Oui. La formule Gratuit donne accès au tableau de bord, au portefeuille, au suivi des dividendes, à BRVM Inspiration, au lexique et aux parcours Débutant de l'Académie, sans limite de durée. Les parcours Intermédiaire et Expert sont inclus dans Premium.",
  },
  {
    q: "Comment se passe le paiement ?",
    a: "L'achat se fait sur la boutique sécurisée Chariow, en un seul paiement. Aucune donnée de carte bancaire n'est saisie ni conservée sur BRVM PILOT.",
  },
  {
    q: "Comment mon accès Premium est-il activé ?",
    a: `${ACTIVATION_STEPS} Vous recevez une notification dès l'activation.`,
  },
  {
    q: "Que comprend l'Accompagnement ?",
    a: "Les deux e-books, l'accès Premium, une mise en relation avec une SGI pour ouvrir votre compte-titres, une stratégie définie ensemble selon votre profil et des outils de suivi. Les décisions d'investissement restent les vôtres.",
  },
  {
    q: "BRVM PILOT achète-t-il des actions pour moi ?",
    a: "Non. BRVM PILOT est une plateforme éducative : elle n'est ni une SGI ni un conseiller agréé. Pour acheter des titres, vous passez par une SGI agréée.",
  },
];

export default async function TarifsPage() {
  const [plans, current] = await Promise.all([getPlans(), getSessionUserId()]);
  const loggedIn = Boolean(current);
  const faq = plans.some((p) => p.code === "essentiel") ? [FAQ[0], ESSENTIEL_FAQ, ...FAQ.slice(1)] : FAQ;

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Tarifs</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Investissez avec connaissance, à votre rythme.</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Commencez gratuitement.{plans.some((p) => p.code === "essentiel") ? " Débloquez l'assistant IA et les vidéos BRVM avec l'offre Essentiel ; achetez" : " Achetez"} l'e-book pour débloquer Premium, ou faites-vous accompagner jusqu'à votre premier investissement.
        </p>
      </div>

      <div className={cn("mt-12 grid gap-5 md:grid-cols-2", plans.length >= 4 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
        {plans.map((plan) => {
          const featured = plan.code === "premium";
          const paid = plan.price_fcfa > 0;
          const href = !loggedIn ? (paid ? `/inscription?offre=${plan.code}` : "/inscription") : paid ? `/abonnement?offre=${plan.code}#activer` : "/tableau-de-bord";
          const cta = !loggedIn ? (paid ? "Déjà acheté ? Créer mon compte et l'activer" : "Créer mon compte gratuit") : paid ? "Déjà acheté ? Activer mon accès" : "Accéder à mon espace";
          return (
            <PlanCard key={plan.id} plan={plan} compact={plans.length >= 4}>
              {paid && plan.purchase_url ? (
                <div className="mt-7 space-y-2">
                  <a
                    href={plan.purchase_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonVariants({ variant: featured ? "default" : "outline" }), "h-auto min-h-11 w-full py-2 text-center whitespace-normal")}
                  >
                    {purchaseLabel(plan.code)} <ExternalLink aria-hidden />
                    <span className="sr-only">(boutique Chariow, nouvel onglet)</span>
                  </a>
                  <Link href={href} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-auto min-h-8 w-full py-1.5 text-center whitespace-normal")}>
                    {cta}
                  </Link>
                </div>
              ) : (
                <Link href={href} className={cn(buttonVariants({ variant: featured ? "default" : "outline" }), "mt-7 h-11 w-full")}>
                  {paid ? `Choisir ${plan.name}` : cta}
                </Link>
              )}
            </PlanCard>
          );
        })}
      </div>

      <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-muted-foreground">
        {ACTIVATION_STEPS}{" "}
        <Link href="/contact" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
          Contacter le fondateur
        </Link>
      </p>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-semibold tracking-tight">Questions fréquentes</h2>
        <div className="mt-6 divide-y rounded-xl border bg-card">
          {faq.map((item) => (
            <details key={item.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium marker:hidden">{item.q}</summary>
              <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
        <Disclaimer className="mt-8" />
      </section>
    </div>
  );
}
