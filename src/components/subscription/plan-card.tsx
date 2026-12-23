import { Check } from "lucide-react";
import { formatFCFA } from "@/lib/format";
import { planPriceSuffix } from "@/lib/payments/plans";
import type { Database } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

type Plan = Database["public"]["Tables"]["subscription_plans"]["Row"];

/**
 * Carte d'une formule (prix, description, contenu détaillé) : la même présentation sur la page
 * Tarifs et sur la page Offres et abonnement de l'espace membre. Les boutons sont fournis par la page.
 */
export function PlanCard({
  plan,
  compact,
  featured = plan.code === "premium",
  ribbon = featured ? "Le plus choisi" : null,
  highlight = featured,
  status,
  headingLevel = 2,
  children,
}: {
  plan: Plan;
  /** Niveau du titre de la carte (3 sous un titre de section) */
  headingLevel?: 2 | 3;
  /** Prix en plus petit (quatre formules côte à côte) */
  compact?: boolean;
  featured?: boolean;
  /** Bandeau au-dessus de la carte */
  ribbon?: string | null;
  /** Bordure dorée */
  highlight?: boolean;
  /** Ligne d'état sous le prix (formule en cours, incluse…) */
  status?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const paid = plan.price_fcfa > 0;
  const suffix = planPriceSuffix(plan.billing_period, plan.price_fcfa);
  return (
    <section
      aria-labelledby={`offre-${plan.code}`}
      className={cn("relative flex flex-col rounded-2xl border bg-card p-6 sm:p-7", highlight && "border-gold/60 ring-1 ring-gold/30")}
    >
      {ribbon && <span className="absolute -top-3 left-6 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-[#101114]">{ribbon}</span>}
      <Heading id={`offre-${plan.code}`} className="text-lg font-semibold">
        {plan.name}
      </Heading>
      {plan.description && <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>}
      <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
        <span className={cn("font-semibold tracking-tight whitespace-nowrap tabular-nums", compact ? "text-3xl" : "text-4xl")}>{paid ? formatFCFA(plan.price_fcfa) : "0 FCFA"}</span>
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </p>
      {paid && plan.is_price_indicative && <p className="mt-1 text-xs text-muted-foreground">Prix indicatif, susceptible d'évoluer.</p>}
      {status}
      <ul className="mt-6 flex-1 space-y-2.5 text-sm">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
