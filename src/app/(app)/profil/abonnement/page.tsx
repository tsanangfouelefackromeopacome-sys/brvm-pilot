import type { Metadata } from "next";
import { CheckCircle2, Clock, FileDown } from "lucide-react";
import Link from "next/link";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { SubscriptionRequestForm } from "@/components/subscription/request-form";
import { StorePurchaseClaim } from "@/components/subscription/store-purchase-claim";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { formatDate, formatFCFA } from "@/lib/format";
import { USER_GUIDE_PDF } from "@/lib/guide";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, paymentChannels } from "@/lib/payments/config";
import { isPaidPlanCode, planPriceSuffix, planRank, type PaidPlanCode } from "@/lib/payments/plans";
import { chariowConfigured, chariowPulseConfigured } from "@/lib/store/chariow";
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
  const now = new Date().toISOString();
  const current = (subscriptions ?? []).filter((s) => s.status === "active" && (!s.ends_at || s.ends_at > now));
  // Accès en cours le plus élevé ; un accès Essentiel acheté pendant un accès Premium commence après lui
  const active = current.filter((s) => !s.starts_at || s.starts_at <= now).sort((a, b) => planRank(b.subscription_plans?.code) - planRank(a.subscription_plans?.code))[0];
  const upcoming = current.find((s) => s.starts_at && s.starts_at > now);
  const pending = subscriptions?.find((s) => s.status === "en_attente");
  const paidPlans = plans.filter((p) => p.price_fcfa > 0 && isPaidPlanCode(p.code));
  const options = paidPlans
    .map((p) => ({
      code: p.code as PaidPlanCode,
      name: p.name,
      priceLabel: `${formatFCFA(p.price_fcfa)} ${planPriceSuffix(p.billing_period, p.price_fcfa) ?? ""}`.trim(),
      channels: paymentChannels(p),
    }))
    .filter((p) => p.channels.available);
  const instructions = options.find((o) => o.channels.mobileMoneyInstructions)?.channels.mobileMoneyInstructions ?? null;
  const shops = options.flatMap((o) => (o.channels.externalUrl ? [{ code: o.code, name: o.name, priceLabel: o.priceLabel, url: o.channels.externalUrl }] : []));
  const autoClaim = (chariowConfigured() || chariowPulseConfigured()) && shops.length > 0;
  const requestForm = (
    <SubscriptionRequestForm plans={options.map((o) => ({ code: o.code, name: o.name, priceLabel: o.priceLabel, externalUrl: o.channels.externalUrl }))} defaultPlan={offre ?? "premium"} mobileMoneyInstructions={instructions} />
  );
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
                : roleLabel ?? "Accès aux fonctionnalités gratuites, sans limite de durée."}
            </p>
            {upcoming && (
              <p className="mt-1 text-sm text-muted-foreground">
                Ensuite : {upcoming.subscription_plans?.name} du {formatDate(upcoming.starts_at)}
                {upcoming.ends_at ? ` au ${formatDate(upcoming.ends_at)}` : ""}
              </p>
            )}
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
                Votre demande {pending.subscription_plans?.name} du {formatDate(pending.created_at)} est en attente. Elle s'active automatiquement dès que la boutique confirme l'achat ; sinon le fondateur la vérifie. Vous recevrez une notification dès l'activation.
              </span>
            </p>
            <ConfirmActionButton action={cancelSubscriptionRequestAction.bind(null, pending.id)} label="Annuler la demande" confirmTitle="Annuler cette demande ?" confirmText="Si vous avez déjà payé, contactez-nous plutôt pour l'activation ou un remboursement." />
          </div>
        </SectionCard>
      ) : options.length ? (
        <SectionCard
          title={active ? "Renouveler ou changer de formule" : "Activer une offre"}
          description={
            active
              ? "Chaque achat donne 12 mois d'accès ; un nouvel achat s'ajoute à la durée restante. Achat sur la boutique sécurisée Chariow — aucune donnée de carte n'est saisie sur BRVM PILOT."
              : "Chaque achat donne 12 mois d'accès. Achat sur la boutique sécurisée Chariow — aucune donnée de carte n'est saisie sur BRVM PILOT."
          }
        >
          {autoClaim ? (
            <>
              <StorePurchaseClaim shops={shops} accountEmail={profile.email} autoByEmail={chariowPulseConfigured()} defaultPlan={offre} />
              <details className="mt-5 border-t pt-4 text-sm">
                <summary className="cursor-pointer font-medium">Autre moyen : demande vérifiée par l'équipe</summary>
                <div className="mt-4">{requestForm}</div>
              </details>
            </>
          ) : (
            requestForm
          )}
          <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
            Vous avez acheté mais vous n'avez pas de code, ou vous préférez qu'on s'en occupe ?{" "}
            <Link href="/contact" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
              Contactez le fondateur
            </Link>{" "}
            : il vérifie votre achat et active votre accès.
          </p>
        </SectionCard>
      ) : (
        <SectionCard title="Activer une offre">
          <p className="text-sm text-muted-foreground">
            L'achat en ligne n'est pas encore ouvert. En attendant, toutes les fonctionnalités gratuites restent accessibles ;{" "}
            <Link href="/contact" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
              contactez le fondateur
            </Link>{" "}
            pour toute question.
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

      <SectionCard title="Guide d'utilisation" description="Toutes les fonctionnalités de l'application expliquées pas à pas, à garder sur votre téléphone.">
        <a href={USER_GUIDE_PDF} download className="inline-flex items-center gap-2 text-sm font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
          <FileDown className="size-4" aria-hidden /> Télécharger le guide (PDF, 12 pages)
        </a>
      </SectionCard>
    </div>
  );
}
