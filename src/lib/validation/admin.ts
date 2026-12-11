import { z } from "zod";

export const USER_ROLES = ["gratuit", "premium", "administrateur"] as const;
export const ROLE_LABEL: Record<string, string> = { gratuit: "Gratuit", premium: "Premium (attribué)", administrateur: "Administrateur" };

export const BROADCAST_AUDIENCES = [
  { code: "tous", label: "Tous les comptes actifs", preference: null },
  { code: "actualites", label: "Comptes abonnés aux actualités", preference: "actualites" },
  { code: "academie", label: "Comptes abonnés aux nouveautés de l'Académie", preference: "academie" },
  { code: "citation_du_jour", label: "Comptes abonnés à la citation du jour", preference: "citation_du_jour" },
] as const;

export const broadcastSchema = z.object({
  kind: z.enum(["systeme", "actualite", "academie"], "Choisissez un type."),
  audience: z.enum(["tous", "actualites", "academie", "citation_du_jour"], "Choisissez les destinataires."),
  title: z.string().trim().min(2, "2 caractères minimum.").max(160, "160 caractères maximum."),
  body: z.string().trim().max(1000, "1 000 caractères maximum."),
  link: z
    .string()
    .trim()
    .max(200, "200 caractères maximum.")
    .refine((v) => v === "" || /^\/[A-Za-z0-9/_?=&#%.-]*$/.test(v), "Lien interne uniquement (ex. : /academie)."),
  confirm: z.literal(true, "Confirmez l'envoi à tous les destinataires."),
});

export type BroadcastInput = z.input<typeof broadcastSchema>;
export type BroadcastValues = z.output<typeof broadcastSchema>;
