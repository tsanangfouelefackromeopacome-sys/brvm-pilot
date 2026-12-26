"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mailboxSettings, sendEmail } from "@/lib/email";
import { PAID_PLAN_CODES } from "@/lib/payments/plans";
import { chariowProductIdFromUrl, checkChariowKey } from "@/lib/store/chariow";
import { createServiceClient } from "@/lib/supabase/admin";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { syncStoreSales } from "@/server/jobs/store-sync";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };

const reviewSchema = z.object({
  subscriptionId: z.uuid(),
  approve: z.boolean(),
  months: z.coerce.number().int().min(1).max(12),
  note: z.string().trim().max(300).optional(),
});

const durationText = (months: number) => `pour ${months} mois`;

/**
 * Validation d'une demande d'abonnement APRÈS vérification réelle de la réception
 * des fonds (relevé Mobile Money, tableau de bord du prestataire…). La règle est
 * appliquée en base (admin_review_subscription : rôle administrateur exigé).
 */
export async function reviewSubscriptionAction(input: z.input<typeof reviewSchema>): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide." };
  const { subscriptionId, approve, months, note } = parsed.data;

  const { data: sub } = await ctx.supabase
    .from("subscriptions")
    .select("user_id, subscription_plans(name), profiles!subscriptions_user_id_fkey(email, full_name)")
    .eq("id", subscriptionId)
    .maybeSingle();
  const { error } = await ctx.supabase.rpc("admin_review_subscription", {
    p_subscription_id: subscriptionId,
    p_approve: approve,
    p_months: months,
    p_note: note || undefined,
  });
  if (error)
    return {
      ok: false,
      error: error.code === "P0002" ? "Demande introuvable ou déjà traitée." : error.code === "23505" ? "Ce code a déjà activé un autre compte : validation refusée." : "Opération impossible.",
    };

  const email = sub?.profiles?.email;
  if (email) {
    const plan = sub?.subscription_plans?.name ?? "Premium";
    // Une question sur l'accès relève de l'assistance : la réponse du membre arrive sur support@
    const replyTo = mailboxSettings().support.address ?? undefined;
    await sendEmail(
      approve
        ? {
            to: email,
            replyTo,
            subject: `Votre accès ${plan} BRVM PILOT est actif`,
            text: `Bonjour${sub?.profiles?.full_name ? ` ${sub.profiles.full_name}` : ""},\n\nVotre achat a été vérifié : votre accès ${plan} est actif ${durationText(months)}.\n\nBon apprentissage sur BRVM PILOT !`,
          }
        : {
            to: email,
            replyTo,
            subject: "Votre demande d'abonnement BRVM PILOT",
            text: `Bonjour,\n\nNous n'avons pas pu vérifier le paiement déclaré pour votre abonnement ${plan}.${note ? `\n\nMotif : ${note}` : ""}\n\nRépondez à ce message si vous pensez qu'il s'agit d'une erreur.`,
          },
    );
  }
  revalidatePath("/admin/paiements");
  revalidatePath("/admin");
  return { ok: true, message: approve ? "Accès activé." : "Demande refusée." };
}

const grantSchema = z.object({
  userId: z.uuid(),
  planCode: z.enum(PAID_PLAN_CODES),
  months: z.coerce.number().int().min(1).max(12),
  note: z.string().trim().max(300).optional(),
});

/**
 * Activation directe d'une offre par un administrateur, pour un membre qui a contacté
 * le fondateur après son achat. L'achat est vérifié par l'administrateur ; aucun
 * paiement n'est créé ni présumé. Règle appliquée en base (admin_grant_subscription).
 */
export async function grantSubscriptionAction(input: z.input<typeof grantSchema>): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide." };
  const { userId, planCode, months, note } = parsed.data;
  const { error } = await ctx.supabase.rpc("admin_grant_subscription", {
    p_user_id: userId,
    p_plan_code: planCode,
    p_months: months,
    p_note: note || undefined,
  });
  if (error) return { ok: false, error: error.code === "P0002" ? "Compte ou offre introuvable." : "Opération impossible." };
  revalidatePath("/admin/utilisateurs");
  revalidatePath("/admin/paiements");
  return { ok: true, message: `Accès activé ${durationText(months)}.` };
}

const planSchema = z.object({
  planId: z.uuid(),
  priceFcfa: z.coerce.number().int().min(0, "Prix invalide.").max(10_000_000),
  purchaseUrl: z
    .string()
    .trim()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https:\/\/\S+$/i.test(v), "Le lien doit commencer par https://"),
  isActive: z.boolean(),
});

/** Paramétrage d'une offre : prix et lien de paiement du prestataire externe. */
export async function updatePlanAction(input: z.input<typeof planSchema>): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Valeurs invalides.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  // Le lien du produit Chariow contient son identifiant (prd_…) : il sert à reconnaître
  // automatiquement les ventes de cette offre (activation sans intervention).
  const storeProductId = v.purchaseUrl ? chariowProductIdFromUrl(v.purchaseUrl) : null;
  const { error } = await ctx.supabase
    .from("subscription_plans")
    .update({ price_fcfa: v.priceFcfa, purchase_url: v.purchaseUrl, is_active: v.isActive, ...(storeProductId ? { store_product_id: storeProductId } : {}) })
    .eq("id", v.planId);
  if (error) return { ok: false, error: error.code === "23505" ? "Ce produit Chariow est déjà associé à une autre offre." : "Enregistrement impossible." };
  await logAdminAction(ctx, "offre_modifiee", "subscription_plan", v.planId, { prix: v.priceFcfa, lien: Boolean(v.purchaseUrl), active: v.isActive });
  revalidatePath("/tarifs");
  revalidatePath("/abonnement");
  revalidatePath("/admin/paiements");
  return { ok: true, message: "Offre mise à jour." };
}

/** Vérifie que la clé API de la boutique Chariow est acceptée (aucune donnée de vente renvoyée). */
export async function checkShopKeyAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const { status, refusal } = await checkChariowKey();
  if (status === "ok") return { ok: true, message: "Clé API valide : la boutique l'accepte. Les numéros de commande seront vérifiés automatiquement." };
  if (status === "absente") return { ok: false, error: "Clé API absente : ajoutez CHARIOW_API_KEY dans Vercel, puis redéployez." };
  const said = refusal?.message ? ` Réponse de Chariow : « ${refusal.message} »` : "";
  if (status === "sans_permission") {
    const missing = refusal?.missingScopes.length ? refusal.missingScopes.join(", ") : null;
    return {
      ok: false,
      error: missing
        ? `Clé reconnue, mais il lui manque la permission : ${missing}. Créez une nouvelle clé dans Chariow en cochant « Lire les ventes » (sales.read), remplacez CHARIOW_API_KEY dans Vercel, puis demandez un redéploiement.${said}`
        : refusal?.detail
          ? `Requête refusée avant d'atteindre la boutique (erreur 403, sans message de Chariow) : probablement le pare-feu de Chariow qui bloque les serveurs de BRVM PILOT. Détail technique : ${refusal.detail}`
          : `Clé reconnue, mais refusée par la boutique (erreur 403).${said || " Chariow n'a pas donné de raison."}`,
    };
  }
  if (status === "inconnue")
    return { ok: false, error: `Clé inconnue de la boutique (erreur 401) : la valeur enregistrée dans Vercel n'est pas une clé active. Créez une nouvelle clé dans Chariow, remplacez CHARIOW_API_KEY dans Vercel, puis demandez un redéploiement.${said}` };
  return { ok: false, error: "La boutique ne répond pas pour le moment. Réessayez dans quelques minutes." };
}

/**
 * Rattrapage des ventes de la boutique (bouton de l'administration) : lit les ventes payées
 * par l'API Chariow et enregistre celles que la boutique n'a pas notifiées.
 */
export async function syncShopSalesAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const res = await syncStoreSales(createServiceClient());
  revalidatePath("/admin/paiements");
  if (res.status === "non_configure") return { ok: false, error: "Clé API absente : ajoutez CHARIOW_API_KEY dans Vercel, puis redéployez." };
  if (res.status === "injoignable") return { ok: false, error: "La boutique ne répond pas pour le moment. Réessayez dans quelques minutes." };
  if (res.status === "refusee") {
    const r = res.refusal;
    if (res.httpStatus === 401) return { ok: false, error: "Clé inconnue de la boutique (erreur 401) : créez une nouvelle clé dans Chariow avec « Lire les ventes », remplacez CHARIOW_API_KEY dans Vercel, puis demandez un redéploiement." };
    if (r?.missingScopes.length) return { ok: false, error: `Il manque à la clé la permission : ${r.missingScopes.join(", ")}. Créez une nouvelle clé dans Chariow en cochant « Lire les ventes », remplacez CHARIOW_API_KEY dans Vercel, puis demandez un redéploiement.` };
    return {
      ok: false,
      error: r?.detail
        ? `La boutique refuse la lecture des ventes depuis les serveurs de BRVM PILOT (erreur 403, probablement son pare-feu). Les ventes notifiées par la boutique continuent d'activer les accès. Détail technique : ${r.detail}`
        : `La boutique refuse la lecture des ventes (erreur 403).${r?.message ? ` Réponse de Chariow : « ${r.message} »` : ""}`,
    };
  }
  await logAdminAction(ctx, "boutique_rattrapage", "store_purchase", null, { lues: res.read, nouvelles: res.recorded, activees: res.activated });
  const found = `${res.read} vente(s) lue(s) dans la boutique, dont ${res.matching} pour les offres BRVM PILOT.`;
  if (!res.recorded) return { ok: true, message: `${found} Aucune vente manquante : tout était déjà enregistré.` };
  return {
    ok: true,
    message: `${found} ${res.recorded} vente(s) manquante(s) enregistrée(s) : ${res.activated} accès activé(s) tout de suite, ${res.waiting} en attente du numéro de commande (l'acheteur le saisit dans Offres et abonnement, activation immédiate).${res.errors ? ` ${res.errors} erreur(s) : voir le journal ci-dessous.` : ""}`,
  };
}
