"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };

const reviewSchema = z.object({
  subscriptionId: z.uuid(),
  approve: z.boolean(),
  months: z.coerce.number().int().min(1).max(24),
  note: z.string().trim().max(300).optional(),
});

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
  if (error) return { ok: false, error: error.code === "P0002" ? "Demande introuvable ou déjà traitée." : "Opération impossible." };

  const email = sub?.profiles?.email;
  if (email) {
    const plan = sub?.subscription_plans?.name ?? "Premium";
    await sendEmail(
      approve
        ? {
            to: email,
            subject: `Votre abonnement ${plan} BRVM PILOT est actif`,
            text: `Bonjour${sub?.profiles?.full_name ? ` ${sub.profiles.full_name}` : ""},\n\nVotre paiement a été vérifié : votre abonnement ${plan} est actif pour ${months} mois.\n\nBon apprentissage sur BRVM PILOT !`,
          }
        : {
            to: email,
            subject: "Votre demande d'abonnement BRVM PILOT",
            text: `Bonjour,\n\nNous n'avons pas pu vérifier le paiement déclaré pour votre abonnement ${plan}.${note ? `\n\nMotif : ${note}` : ""}\n\nRépondez à ce message si vous pensez qu'il s'agit d'une erreur.`,
          },
    );
  }
  revalidatePath("/admin/paiements");
  revalidatePath("/admin");
  return { ok: true, message: approve ? "Abonnement activé." : "Demande refusée." };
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
  const { error } = await ctx.supabase
    .from("subscription_plans")
    .update({ price_fcfa: v.priceFcfa, purchase_url: v.purchaseUrl, is_active: v.isActive })
    .eq("id", v.planId);
  if (error) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, "offre_modifiee", "subscription_plan", v.planId, { prix: v.priceFcfa, lien: Boolean(v.purchaseUrl), active: v.isActive });
  revalidatePath("/tarifs");
  revalidatePath("/profil/abonnement");
  revalidatePath("/admin/paiements");
  return { ok: true, message: "Offre mise à jour." };
}
