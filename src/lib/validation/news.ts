import { z } from "zod";

export const NEWS_CATEGORY_CODES = [
  "actualites_brvm",
  "societes_cotees",
  "resultats_financiers",
  "dividendes",
  "economie_uemoa",
  "marches_financiers",
  "education_financiere",
  "reglementation",
] as const;

export const NEWS_STATUSES = ["brouillon", "publie", "archive"] as const;

export const NEWS_STATUS_LABEL: Record<string, string> = { brouillon: "Brouillon", publie: "Publiée", archive: "Archivée" };

const httpUrl = z
  .string()
  .trim()
  .max(500, "500 caractères maximum.")
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "Indiquez le lien complet de l'article original (https://…).");

/**
 * Date et heure de publication. Côté navigateur, la valeur « datetime-local » est
 * convertie en ISO (fuseau de l'utilisateur) ; le serveur reçoit et revalide l'ISO.
 */
const publishedAt = z
  .string()
  .min(1, "Date requise.")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Date invalide.")
  .transform((v) => new Date(v).toISOString())
  .refine((v) => Date.parse(v) <= Date.now() + 24 * 3600 * 1000, "La date ne peut pas être dans le futur.");

export const newsSchema = z
  .object({
    category: z.enum(NEWS_CATEGORY_CODES, "Choisissez une catégorie."),
    title: z.string().trim().min(5, "5 caractères minimum.").max(200, "200 caractères maximum."),
    sourceName: z.string().trim().min(2, "Indiquez la source.").max(120, "120 caractères maximum."),
    originalUrl: httpUrl,
    summary: z.string().trim().min(10, "10 caractères minimum.").max(800, "800 caractères maximum."),
    publishedAt,
    status: z.enum(NEWS_STATUSES),
    summaryIsOriginal: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.status === "publie" && !v.summaryIsOriginal) {
      ctx.addIssue({
        code: "custom",
        path: ["summaryIsOriginal"],
        message: "Confirmez que le résumé est rédigé avec vos propres mots avant de publier.",
      });
    }
  });

export type NewsInput = z.input<typeof newsSchema>;
export type NewsValues = z.output<typeof newsSchema>;

export const newsSourceSchema = z.object({
  name: z.string().trim().min(2, "2 caractères minimum.").max(120, "120 caractères maximum."),
  url: z
    .string()
    .trim()
    .max(500, "500 caractères maximum.")
    .refine((v) => /^https:\/\/[^\s/@]+\.[^\s/@]+/i.test(v), "Adresse https du flux RSS ou Atom requise."),
  licenseNote: z
    .string()
    .trim()
    .min(20, "Décrivez l'autorisation obtenue (20 caractères minimum).")
    .max(1000, "1 000 caractères maximum."),
  newsCategory: z.enum(NEWS_CATEGORY_CODES, "Choisissez une catégorie."),
  authorizationConfirmed: z.literal(true, "Confirmez que la réutilisation de ce flux est autorisée."),
});

export type NewsSourceInput = z.input<typeof newsSourceSchema>;
export type NewsSourceValues = z.output<typeof newsSourceSchema>;
