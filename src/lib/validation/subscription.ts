import { z } from "zod";

export const subscriptionRequestSchema = z.object({
  planCode: z.enum(["premium", "expert"], { message: "Offre invalide." }),
  method: z.enum(["mobile_money", "lien_externe"], { message: "Choisissez le moyen de paiement utilisé." }),
  reference: z
    .string()
    .trim()
    .min(4, "Indiquez la référence de la transaction (au moins 4 caractères).")
    .max(120, "120 caractères maximum.")
    .regex(/^[\w\s./:#-]+$/u, "Caractères non autorisés dans la référence."),
  confirm: z.literal(true, { message: "Confirmez avoir effectué le paiement." }),
});

export type SubscriptionRequestInput = z.input<typeof subscriptionRequestSchema>;
