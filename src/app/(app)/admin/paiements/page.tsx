import type { Metadata } from "next";
import { PlanSettingsForm, ReviewRequestForm } from "@/components/admin/payment-forms";
import { ShopKeyButton } from "@/components/admin/shop-key-button";
import { ShopSyncButton } from "@/components/admin/shop-sync-button";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatFCFA } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/payments/config";
import { serverEnv } from "@/lib/env";
import { chariowConfigured, chariowPulseConfigured } from "@/lib/store/chariow";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Paiements · Administration" };

/** Offre achetée sur la boutique */
const PLAN_LABEL: Record<string, string> = { essentiel: "Essentiel", premium: "Premium + e-book", expert: "Accompagnement" };

/** Ce que l'application a fait d'une notification de la boutique */
const PULSE_RESULT: Record<string, string> = {
  active: "Accès activé (même adresse e-mail)",
  active_par_code: "Accès activé : numéro déjà saisi par le membre",
  deja_active: "Déjà activé (nouvelle tentative)",
  en_attente_code: "En attente du numéro de commande",
  produit_ignore: "Produit sans offre BRVM PILOT",
  evenement_ignore: "Événement ignoré",
  vente_test: "Essai envoyé par Chariow : rien à activer",
  vente_illisible: "Contenu non reconnu",
  vente_introuvable: "Vente inconnue de la boutique (test ?)",
  vente_non_payee: "Vente non payée",
  boutique_injoignable: "Boutique injoignable, nouvelle tentative prévue",
  cle_inconnue: "Clé API inconnue de la boutique",
  acces_refuse: "Lecture des ventes refusée par la boutique",
};

const EVENT_LABEL: Record<string, string> = {
  "successful.sale": "Vente notifiée",
  rattrapage_api: "Rattrapage par l'API",
};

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
    supabase.from("subscription_plans").select("id, code, name, price_fcfa, purchase_url, is_active, store_product_id").order("position"),
  ]);
  const [{ data: purchases }, { data: deliveries }] = await Promise.all([
    supabase
      .from("store_purchases")
      .select("id, sale_id, plan_code, customer_email, amount, currency, sold_at, source, claimed_at, created_at, profiles(email)")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("store_pulse_deliveries").select("id, event, sale_id, result, verification, detail, received_at").order("received_at", { ascending: false }).limit(15),
  ]);
  const shopKey = chariowConfigured();
  const shopPulse = chariowPulseConfigured();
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
                <p className="mb-2 text-sm font-medium">
                  {p.name}{" "}
                  <span className="font-normal text-muted-foreground">
                    · {p.store_product_id ? `produit Chariow ${p.store_product_id} : ventes reconnues automatiquement` : "aucun produit Chariow associé : collez le lien du produit (https://…/prd_…)"}
                    {p.code === "essentiel" && !p.is_active ? " · offre fermée : l'assistant et les vidéos restent ouverts à tous" : ""}
                  </span>
                </p>
                <PlanSettingsForm plan={p} />
              </div>
            ))}
          <p className="text-xs text-muted-foreground">
            Instructions Mobile Money : {instructions ? "configurées" : "non configurées"} (variable serveur PAYMENT_INSTRUCTIONS).
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Boutique Chariow"
        description="Achats confirmés par la boutique et notifications reçues. Une vente « en attente » s'active dès que l'acheteur saisit son numéro de commande dans Offres et abonnement ; un numéro saisi avant la confirmation s'active dès que la boutique la notifie. Chaque achat donne 12 mois d'accès."
      >
        <div className="space-y-6 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={shopKey ? "border-positive/40 text-positive" : "border-negative/40 text-negative"}>
              Clé API (CHARIOW_API_KEY) : {shopKey ? "configurée" : "absente"}
            </Badge>
            <Badge variant="outline" className={shopPulse ? "border-positive/40 text-positive" : "border-negative/40 text-negative"}>
              Notifications (CHARIOW_PULSE_SECRET) : {shopPulse ? "configurées" : "absentes"}
            </Badge>
            {shopKey && <ShopKeyButton />}
            {shopKey && <ShopSyncButton />}
          </div>

          <div>
            <h3 className="mb-2 font-medium">Achats ({purchases?.length ?? 0})</h3>
            {purchases?.length ? (
              <ul className="divide-y rounded-lg border">
                {purchases.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="font-mono text-xs">{p.sale_id}</span> · {PLAN_LABEL[p.plan_code] ?? p.plan_code}
                      {p.amount != null ? ` · ${p.amount} ${p.currency ?? ""}` : ""}
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDateTime(p.sold_at ?? p.created_at)} · acheteur : {p.customer_email ?? "adresse non transmise"}
                        {p.profiles?.email ? ` · compte : ${p.profiles.email}` : ""}
                      </span>
                    </span>
                    <Badge variant="outline" className={p.claimed_at ? "border-positive/40 text-positive" : "border-gold/40 text-gold-text"}>
                      {p.claimed_at ? (p.profiles ? "Activé" : "Activé (compte supprimé)") : "En attente du numéro de commande"}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Aucun achat reçu de la boutique pour le moment.</p>
            )}
          </div>

          <div>
            <h3 className="mb-2 font-medium">Journal de la boutique (notifications et rattrapages)</h3>
            {deliveries?.length ? (
              <ul className="divide-y rounded-lg border">
                {deliveries.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <span className="min-w-0">
                      {formatDateTime(d.received_at)} · {EVENT_LABEL[d.event] ?? d.event}
                      {d.sale_id && <span className="ml-1 font-mono text-xs">{d.sale_id}</span>}
                      <span className="block text-xs text-muted-foreground">
                        {d.event === "rattrapage_api" ? "Vente lue dans la boutique par son API (non notifiée)" : d.verification === "api_boutique" ? "Vérifiée auprès de la boutique (clé API valide)" : d.verification === "signature_seule" ? "Signature valide, sans vérification par la clé API" : "Signature valide"}
                      </span>
                      {d.detail && (
                        <details className="mt-1 text-xs text-muted-foreground">
                          <summary className="cursor-pointer">{d.event === "rattrapage_api" ? "Détail" : "Format reçu (noms des champs, sans les valeurs)"}</summary>
                          <code className="mt-1 block font-mono break-all">{d.detail}</code>
                        </details>
                      )}
                    </span>
                    <Badge variant="outline">{PULSE_RESULT[d.result] ?? d.result}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Aucune notification signée reçue pour le moment.</p>
            )}
          </div>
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
                  {p.confirmed_via === "validation_admin" ? " (admin)" : p.confirmed_via === "webhook_verifie" ? " (webhook)" : p.confirmed_via === "api_verifiee" ? " (boutique)" : ""}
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
