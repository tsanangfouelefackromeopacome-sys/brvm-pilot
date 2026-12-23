import { Check, ExternalLink, Lock } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatFCFA } from "@/lib/format";

const BENEFITS = [
  "Assistant PILOT IA : vos questions sur la BRVM, des réponses claires en quelques secondes",
  "Vidéos BRVM : les vidéos YouTube sur la BRVM classées par thème, à regarder dans l'application",
  "Parcours vidéo pour bien débuter",
  "Guide d'utilisation complet de l'application (PDF)",
];

/**
 * Encart affiché à la place de l'Assistant PILOT IA ou des Vidéos BRVM pour un membre
 * Gratuit, quand l'offre Essentiel est en vente. Achat sur la boutique Chariow (nouvel
 * onglet) puis activation automatique, ou par le numéro de commande.
 */
export function EssentielLock({ feature, plan }: { feature: string; plan: { name: string; priceFcfa: number; purchaseUrl: string } }) {
  return (
    <section aria-labelledby="essentiel-lock-title" className="mx-auto max-w-2xl rounded-2xl border border-gold/50 bg-card p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-soft">
          <Lock className="size-5 text-gold-text" aria-hidden />
        </span>
        <div>
          <h2 id="essentiel-lock-title" className="text-lg font-semibold">
            {feature} est inclus dans l'offre {plan.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {formatFCFA(plan.priceFcfa)} pour 12 mois · aussi inclus dans Premium et l'Accompagnement
          </p>
        </div>
      </div>
      <ul className="mt-5 space-y-2.5">
        {BENEFITS.map((b) => (
          <li key={b} className="flex items-start gap-2.5 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
            {b}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <a href={plan.purchaseUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg" })}>
          Débloquer pour {formatFCFA(plan.priceFcfa)} <ExternalLink aria-hidden />
          <span className="sr-only">(boutique Chariow, nouvel onglet)</span>
        </a>
        <Link href="/abonnement?offre=essentiel#activer" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Déjà acheté ? Activer mon accès
        </Link>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Après le paiement, votre accès s'active tout seul si vous avez acheté avec l'adresse e-mail de votre compte. Sinon, saisissez le numéro de commande reçu par e-mail.{" "}
        <Link href="/tarifs" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
          Comparer les formules
        </Link>
      </p>
    </section>
  );
}
