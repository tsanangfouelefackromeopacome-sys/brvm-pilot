import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getPlans } from "@/server/queries/commerce";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Gratuit, Premium ou Expert : choisissez la formule BRVM PILOT adaptée à votre parcours d'investisseur.",
};

const FAQ = [
  {
    q: "Puis-je utiliser BRVM PILOT gratuitement ?",
    a: "Oui. La formule Gratuit donne accès au tableau de bord, au portefeuille, au suivi des dividendes, à BRVM Inspiration, au lexique et aux cours d'introduction, sans limite de durée.",
  },
  {
    q: "Comment se passe le paiement ?",
    a: "Le paiement s'effectue par un canal sécurisé indiqué dans votre espace (lien de paiement ou Mobile Money). Vous déclarez ensuite la référence de la transaction ; l'accès est activé après vérification du paiement par notre équipe. Aucune donnée de carte bancaire n'est saisie ni conservée sur BRVM PILOT.",
  },
  {
    q: "Les prix sont-ils définitifs ?",
    a: "Les prix affichés comme indicatifs peuvent évoluer. Le montant applicable est toujours celui indiqué au moment de votre demande.",
  },
  {
    q: "BRVM PILOT achète-t-il des actions pour moi ?",
    a: "Non. BRVM PILOT est une plateforme éducative : elle n'est ni une SGI ni un conseiller agréé. Pour acheter des titres, vous passez par une SGI agréée.",
  },
];

export default async function TarifsPage() {
  const [plans, current] = await Promise.all([getPlans(), getCurrentUser()]);
  const loggedIn = Boolean(current);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Tarifs</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Investissez avec connaissance, à votre rythme.</h1>
        <p className="mt-4 text-lg text-muted-foreground">Commencez gratuitement. Passez à Premium ou Expert quand vous voulez aller plus loin.</p>
      </div>

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {plans.map((plan) => {
          const featured = plan.code === "premium";
          const paid = plan.price_fcfa > 0;
          const href = !loggedIn ? "/inscription" : paid ? `/profil/abonnement?offre=${plan.code}` : "/tableau-de-bord";
          const cta = !loggedIn ? (paid ? `Créer un compte puis choisir ${plan.name}` : "Créer mon compte gratuit") : paid ? `Choisir ${plan.name}` : "Accéder à mon espace";
          return (
            <section
              key={plan.id}
              aria-labelledby={`offre-${plan.code}`}
              className={cn("relative flex flex-col rounded-2xl border bg-card p-6 sm:p-7", featured && "border-gold/60 ring-1 ring-gold/30")}
            >
              {featured && (
                <span className="absolute -top-3 left-6 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-[#101114]">Le plus choisi</span>
              )}
              <h2 id={`offre-${plan.code}`} className="text-lg font-semibold">
                {plan.name}
              </h2>
              {plan.description && <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>}
              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="text-4xl font-semibold tracking-tight tabular-nums">{paid ? formatFCFA(plan.price_fcfa) : "0 FCFA"}</span>
                {paid && plan.billing_period === "mensuel" && <span className="text-sm text-muted-foreground">/ mois</span>}
              </p>
              {paid && plan.is_price_indicative && <p className="mt-1 text-xs text-muted-foreground">Prix indicatif, susceptible d'évoluer.</p>}
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link href={href} className={cn(buttonVariants({ variant: featured ? "default" : "outline" }), "mt-7 h-11 w-full")}>
                {cta}
              </Link>
            </section>
          );
        })}
      </div>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-semibold tracking-tight">Questions fréquentes</h2>
        <div className="mt-6 divide-y rounded-xl border bg-card">
          {FAQ.map((item) => (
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
