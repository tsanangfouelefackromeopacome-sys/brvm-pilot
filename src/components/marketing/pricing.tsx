import { Check, ExternalLink } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatFCFA } from "@/lib/format";
import { planPriceSuffix, purchaseLabel } from "@/lib/payments/plans";
import { cn } from "@/lib/utils";
import type { Database } from "@/lib/supabase/database.types";

type Plan = Database["public"]["Tables"]["subscription_plans"]["Row"];

export function PricingGrid({ plans, currentRole }: { plans: Plan[]; currentRole?: string }) {
  return (
    <div className={cn("grid gap-4 md:grid-cols-2", plans.length >= 4 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
      {plans.map((plan) => {
        const featured = plan.code === "premium";
        return (
          <div
            key={plan.id}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-card p-6",
              featured && "border-gold/60 shadow-[0_0_0_1px_rgba(212,175,101,0.25)]",
            )}
          >
            {featured && (
              <span className="absolute -top-3 left-6 rounded-full bg-gold px-3 py-0.5 text-xs font-semibold text-primary-foreground">
                Le plus choisi
              </span>
            )}
            <h3 className="text-lg font-semibold">{plan.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
            <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
              <span className="tabular text-3xl font-semibold whitespace-nowrap">{plan.price_fcfa === 0 ? "0 FCFA" : formatFCFA(plan.price_fcfa)}</span>
              {planPriceSuffix(plan.billing_period, plan.price_fcfa) && <span className="text-sm text-muted-foreground">{planPriceSuffix(plan.billing_period, plan.price_fcfa)}</span>}
            </p>
            {plan.is_price_indicative && <p className="mt-1 text-xs text-muted-foreground">Prix indicatif</p>}
            <ul className="mt-6 flex-1 space-y-2.5">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-gold-text" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              {plan.code === "gratuit" ? (
                <Link
                  href={currentRole ? "/tableau-de-bord" : "/inscription"}
                  className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}
                >
                  {currentRole ? "Accéder à mon espace" : "Créer mon compte gratuit"}
                </Link>
              ) : plan.purchase_url ? (
                <div className="space-y-2">
                  <a
                    href={plan.purchase_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: featured ? "default" : "outline", size: "lg", className: "w-full" })}
                  >
                    {purchaseLabel(plan.code)} <ExternalLink aria-hidden />
                    <span className="sr-only">(boutique Chariow, nouvel onglet)</span>
                  </a>
                  <Link
                    href={currentRole ? `/abonnement?offre=${plan.code}#activer` : `/inscription?offre=${plan.code}`}
                    className={buttonVariants({ variant: "ghost", size: "sm", className: "w-full" })}
                  >
                    Déjà acheté ? Activer mon accès
                  </Link>
                </div>
              ) : (
                <Link
                  href={currentRole ? `/abonnement?offre=${plan.code}#activer` : `/inscription?offre=${plan.code}`}
                  className={buttonVariants({ variant: featured ? "default" : "outline", size: "lg", className: "w-full" })}
                >
                  Choisir {plan.name}
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
