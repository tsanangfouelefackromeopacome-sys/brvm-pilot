import type { Metadata } from "next";
import { CheckCircle2, Clock } from "lucide-react";
import Link from "next/link";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { SubscriptionRequestForm } from "@/components/subscription/request-form";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { formatDate, formatFCFA } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, paymentChannels } from "@/lib/payments/config";
import { createClient } from "@/lib/supabase/server";
import { cancelSubscriptionRequestAction } from "@/server/actions/subscription";
import { getPlans } from "@/server/queries/commerce";

export const metadata: Metadata = { title: "Abonnement" };

export default async function AbonnementPage({ searchParams }: { searchParams: Promise<{ offre?: string }> }) {
  const { profile } = await requireUser();
  const { offre } = await searchParams;
  const supabase = await createClient();
  const [plans, { data: subscriptions }, { data: payments }, { data: premium }] = await Promise.all([
    getPlans(),
    supabase.from("subscriptions").select("id, status, starts_at, ends_at, created_at, subscription_plans(name, code)").order("created_at", { ascending: false }).limit(20),
    supabase.from("payments").select("id, purpose, amount_fcfa, provider, provider_reference, status, created_at").order("created_at", { ascending: false }).limit(20),
    supabase.rpc("has_premium_access"),
  ]);
  const active = subscriptions?.find((s) => s.status === "active" && (!s.ends_at || s.ends_at > new Date().toISOString()));
  const pending = subscriptions?.find((s) => s.status === "en_attente");
  const paidPlans = plans.filter((p) => p.price_fcfa > 0 && (p.code === "premium" || p.code === "expert"));
  const options = paidPlans
    .map((p) => ({ code: p.code as "premium" | "expert", name: p.name, priceLabel: `${formatFCFA(p.price_fcfa)}${p.billing_period === "mensuel" ? " / mois" : ""}`, channels: paymentChannels(p) }))
    .filter((p) => p.channels.available);
  const instructions = options.find((o) => o.channels.mobileMoneyInstructions)?.channels.mobileMoneyInstructions ?? null;
  const roleLabel = profile.role === "administrateur" ? "Administrateur (accès complet)" : profile.role === "premium" ? "Premium (attribué par l'équipe)" : null;

  return (
    <div className="space-y-6">
      <SectionCard title="Ma formule">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xl font-semibold">{active ? active.subscription_plans?.name : premium ? "Premium" : "Gratuit"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {active
                ? `Actif depuis le ${formatDate(active.starts_at)}${active.ends_at ? ` · jusqu'au ${formatDate(active.ends_at)}` : ""}`
                : roleLabel ?? "Accès aux fonctionnalités essentielles, sans limite de durée."}
            </p>
          </div>
          <Link href="/tarifs" className="text-sm font-medium text-gold-text hover:underline">
            Comparer les formules
          </Link>
        </div>
      </SectionCard>

      {pending ? (
        <SectionCard title="Demande en cours">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2.5 text-sm">
              <Clock className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden />
              <span>
                Votre demande {pending.subscription_plans?.name} du {formatDate(pending.created_at)} est en attente de vérification du paiement. Vous recevrez une notification dès sa validation.
              </span>
            </p>
            <ConfirmActionButton action={cancelSubscriptionRequestAction.bind(null, pending.id)} label="Annuler la demande" confirmTitle="Annuler cette demande ?" confirmText="Si vous avez déjà payé, contactez-nous plutôt pour un remboursement." />
          </div>
        </SectionCard>
      ) : options.length ? (
        <SectionCard title={active ? "Prolonger ou changer de formule" : "Passer à Premium ou Expert"} description="Paiement par un canal sécurisé externe — aucune donnée de carte n'est saisie sur BRVM PILOT.">
          <SubscriptionRequestForm plans={options.map((o) => ({ code: o.code, name: o.name, priceLabel: o.priceLabel, externalUrl: o.channels.externalUrl }))} defaultPlan={offre ?? "premium"} mobileMoneyInstructions={instructions} />
        </SectionCard>
      ) : (
        <SectionCard title="Passer à Premium ou Expert">
          <p className="text-sm text-muted-foreground">
            Le paiement des abonnements n'est pas encore ouvert. Les formules Premium et Expert seront disponibles prochainement ; en attente, toutes les fonctionnalités gratuites restent accessibles.
          </p>
        </SectionCard>
      )}

      <SectionCard title="Historique des paiements">
        {payments?.length ? (
          <ul className="divide-y text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  {formatDate(p.created_at)} · {formatFCFA(p.amount_fcfa)} · {PAYMENT_METHOD_LABEL[p.provider] ?? p.provider}
                  {p.provider_reference && <span className="block text-xs text-muted-foreground">Réf. {p.provider_reference}</span>}
                </span>
                <Badge variant="outline" className={p.status === "reussi" ? "border-positive/40 text-positive" : p.status === "en_attente" ? "border-gold/40 text-gold-text" : ""}>
                  {p.status === "reussi" && <CheckCircle2 className="size-3" aria-hidden />} {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aucun paiement enregistré.</p>
        )}
      </SectionCard>
    </div>
  );
}
