import { z } from "zod";

export const COUNTRIES = [
  "Bénin",
  "Burkina Faso",
  "Cameroun",
  "Côte d'Ivoire",
  "Guinée-Bissau",
  "Mali",
  "Niger",
  "Sénégal",
  "Togo",
  "Autre pays",
] as const;

export const INVESTOR_LEVELS = [
  { value: "debutant", label: "Débutant", description: "Je découvre la bourse et la BRVM." },
  { value: "intermediaire", label: "Intermédiaire", description: "J'ai déjà acheté quelques actions." },
  { value: "avance", label: "Avancé", description: "J'analyse les entreprises et je gère un portefeuille." },
] as const;

export const NOTIFICATION_KEYS = [
  { key: "bilan_du_soir", label: "Bilan du soir", description: "Après chaque séance de bourse, le bilan du jour et l'effet sur votre portefeuille." },
  { key: "citation_du_jour", label: "Citation du jour", description: "Un message d'inspiration chaque matin." },
  { key: "alertes_dividendes", label: "Alertes dividendes", description: "Dates de détachement et de paiement des titres que vous détenez." },
  { key: "actualites", label: "Actualités", description: "Les nouvelles publications importantes." },
  { key: "academie", label: "Académie", description: "Nouveaux cours et rappels de progression." },
] as const;

export const notificationPreferencesSchema = z.object({
  bilan_du_soir: z.boolean(),
  citation_du_jour: z.boolean(),
  alertes_dividendes: z.boolean(),
  actualites: z.boolean(),
  academie: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  bilan_du_soir: true,
  citation_du_jour: true,
  alertes_dividendes: true,
  actualites: true,
  academie: true,
};

export function parseNotificationPreferences(value: unknown): NotificationPreferences {
  const parsed = notificationPreferencesSchema.partial().safeParse(value);
  return { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(parsed.success ? parsed.data : {}) };
}

const fullName = z
  .string()
  .trim()
  .min(2, "Indiquez au moins 2 caractères.")
  .max(80, "80 caractères maximum.")
  .regex(/^[^<>]*$/, "Caractères non autorisés.");

export const onboardingSchema = z.object({
  fullName,
  country: z.enum(COUNTRIES, { message: "Choisissez un pays." }),
  investorLevel: z.enum(["debutant", "intermediaire", "avance"], { message: "Choisissez votre niveau." }),
  notifications: notificationPreferencesSchema,
});

export const profileSchema = z.object({
  fullName,
  country: z.enum(COUNTRIES, { message: "Choisissez un pays." }),
  investorLevel: z.enum(["debutant", "intermediaire", "avance"]),
});

export const preferencesSchema = z.object({
  notifications: notificationPreferencesSchema,
  aiPortfolioAccess: z.boolean(),
  theme: z.enum(["dark", "light", "system"]),
});

export const deleteAccountSchema = z.object({
  confirmation: z.literal("SUPPRIMER", { message: "Saisissez SUPPRIMER en majuscules pour confirmer." }),
});
