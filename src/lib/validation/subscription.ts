import { z } from "zod";
import { PAID_PLAN_CODES } from "@/lib/payments/plans";

export const subscriptionRequestSchema = z.object({
  planCode: z.enum(PAID_PLAN_CODES, { message: "Offre invalide." }),
  method: z.enum(["mobile_money", "lien_externe"], { message: "Choisissez le moyen de paiement utilisé." }),
  reference: z
    .string()
    .trim()
    .min(4, "Indiquez le code reçu ou la référence de la transaction (au moins 4 caractères).")
    .max(120, "120 caractères maximum.")
    .regex(/^[\w\s./:#-]+$/u, "Caractères non autorisés dans le code."),
  confirm: z.literal(true, { message: "Confirmez votre achat ou votre paiement." }),
});

export type SubscriptionRequestInput = z.input<typeof subscriptionRequestSchema>;
