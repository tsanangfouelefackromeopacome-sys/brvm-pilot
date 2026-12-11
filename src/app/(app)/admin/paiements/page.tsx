import type { Metadata } from "next";
import { PlanSettingsForm, ReviewRequestForm } from "@/components/admin/payment-forms";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatFCFA } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/payments/config";
import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Paiements · Administration" };

export default async function AdminPaymentsPage() {
  const supabase = await createClient();
  const [{ data: pending }, { data: payments }, { data: plans }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("id, created_at, subscription_plans(name), profiles!subscriptions_user_id_fkey(email, full_name), payments(amount_fcfa, provider, provider_reference)")
      .eq("status", "en_attente")
      .order("created_at"),
    supabase
      .from("payments")
      .select("id, purpose, amount_fcfa, provider, provider_reference, status, confirmed_via, created_at, profiles!payments_user_id_fkey(email)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("subscription_plans").select("id, code, name, price_fcfa, purchase_url, is_active").order("position"),
  ]);
  const instructions = serverEnv().PAYMENT_INSTRUCTIONS?.trim();

  return (
    <div className="space-y-6">
      <SectionCard
        title={`Demandes d'abonnement à vérifier (${pending?.length ?? 0})`}
        description="Ne validez qu'après avoir constaté la réception des fonds chez le prestataire (montant et référence)."
      >
        {pending?.length ? (
          <ul className="divide-y">
            {pending.map((r) => (
              <li key={r.id} className="grid gap-4 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <div className="text-sm">
                  <p className="font-medium">
                    {r.subscription_plans?.name} · {formatFCFA(r.payments?.amount_fcfa ?? 0)}
                  </p>
                  <p className="text-muted-foreground">{r.profiles?.full_name || r.profiles?.email}</p>
                  <p className="text-xs text-muted-foreground">{r.profiles?.email}</p>
                  <p className="mt-2 text-xs">
                    {PAYMENT_METHOD_LABEL[r.payments?.provider ?? ""] ?? r.payments?.provider} · Réf. <span className="font-mono">{r.payments?.provider_reference}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">Déclaré le {formatDateTime(r.created_at)}</p>
                </div>
                <ReviewRequestForm subscriptionId={r.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune demande en attente.</p>
        )}
      </SectionCard>

      <SectionCard title="Offres et canaux de paiement" description="Sans lien ni instructions Mobile Money, les utilisateurs voient que le paiement n'est pas encore ouvert.">
        <div className="space-y-5">
          {plans
            ?.filter((p) => p.code !== "gratuit")
            .map((p) => (
              <div key={p.id}>
                <p className="mb-2 text-sm font-medium">{p.name}</p>
                <PlanSettingsForm plan={p} />
              </div>
            ))}
          <p className="text-xs text-muted-foreground">
            Instructions Mobile Money : {instructions ? "configurées" : "non configurées"} (variable serveur PAYMENT_INSTRUCTIONS).
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Derniers paiements" contentClassName="p-0 sm:p-0">
        {payments?.length ? (
          <ul className="divide-y text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  {formatDateTime(p.created_at)} · {formatFCFA(p.amount_fcfa)} · {p.purpose}
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.profiles?.email ?? "Utilisateur supprimé"} · {PAYMENT_METHOD_LABEL[p.provider] ?? p.provider}
                    {p.provider_reference ? ` · Réf. ${p.provider_reference}` : ""}
                  </span>
                </span>
                <Badge variant="outline" className={p.status === "reussi" ? "border-positive/40 text-positive" : p.status === "en_attente" ? "border-gold/40 text-gold-text" : ""}>
                  {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                  {p.confirmed_via === "validation_admin" ? " (admin)" : p.confirmed_via === "webhook_verifie" ? " (webhook)" : ""}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-4 text-sm text-muted-foreground sm:px-5">Aucun paiement enregistré.</p>
        )}
      </SectionCard>
    </div>
  );
}
