import { z } from "zod";
import { detectVideoPlatform } from "@/lib/content/videos";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum.`)
    .nullish()
    .transform((v) => (v ? v : null));

const optionalUrl = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || pattern.test(v), message);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");

/** Vidéo associée (facultative) : vide = la vidéo la plus récente est proposée. */
const optionalVideoId = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Vidéo invalide.");

/** Règle commune : un auteur n'est affiché que si l'attribution est vérifiée ET sourcée. */
function attributionRule(
  v: { authorName: string | null; authorVerified: boolean; sourceLabel: string | null },
  ctx: z.RefinementCtx,
) {
  if (v.authorName && !v.authorVerified) {
    ctx.addIssue({ code: "custom", path: ["authorVerified"], message: "Confirmez que l'attribution a été vérifiée, ou retirez l'auteur." });
  }
  if (v.authorName && !v.sourceLabel) {
    ctx.addIssue({ code: "custom", path: ["sourceLabel"], message: "Indiquez la source qui permet de vérifier l'attribution." });
  }
}

export const POST_STATUSES = ["brouillon", "publie", "depublie"] as const;

export const postSchema = z
  .object({
    categoryId: z.uuid("Choisissez une catégorie."),
    title: z.string().trim().min(3, "3 caractères minimum.").max(160, "160 caractères maximum."),
    body: z.string().trim().min(10, "10 caractères minimum.").max(5000, "5 000 caractères maximum."),
    authorName: optionalText(120),
    authorVerified: z.boolean(),
    sourceLabel: optionalText(200),
    sourceUrl: optionalUrl(/^https?:\/\/\S+$/i, "Lien invalide (http:// ou https://)."),
    imageUrl: optionalUrl(/^(https?:\/\/\S+|\/\S*)$/i, "Lien d'image invalide."),
    publishDate: isoDate,
    /** « publie » devient « programme » côté serveur si la date est future */
    status: z.enum(POST_STATUSES),
    /** Validation humaine explicite (obligatoire pour publier une suggestion IA) */
    humanValidated: z.boolean(),
    videoId: optionalVideoId,
  })
  .superRefine(attributionRule);

export type PostInput = z.input<typeof postSchema>;
export type PostValues = z.output<typeof postSchema>;

export const QUOTE_CATEGORIES = ["investissement", "patience", "discipline", "epargne", "education", "motivation"] as const;

export const quoteSchema = z
  .object({
    text: z.string().trim().min(10, "10 caractères minimum.").max(600, "600 caractères maximum."),
    authorName: optionalText(120),
    authorVerified: z.boolean(),
    sourceLabel: optionalText(200),
    sourceUrl: optionalUrl(/^https?:\/\/\S+$/i, "Lien invalide (http:// ou https://)."),
    category: z.enum(QUOTE_CATEGORIES),
    scheduledFor: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Date invalide."),
    isPublished: z.boolean(),
    videoId: optionalVideoId,
    /** Expressions mises en couleur sur l'image : une par ligne, 4 au plus */
    highlights: z
      .string()
      .max(400)
      .optional()
      .transform((v) => [...new Set((v ?? "").split("\n").map((h) => h.trim()).filter(Boolean))])
      .refine((a) => a.length <= 4, "4 expressions au plus.")
      .refine((a) => a.every((h) => h.length <= 80), "80 caractères au plus par expression."),
  })
  .superRefine(attributionRule)
  .superRefine((v, ctx) => {
    const missing = v.highlights.find((h) => !v.text.replace(/[’']/g, "'").includes(h.replace(/[’']/g, "'")));
    if (missing) ctx.addIssue({ code: "custom", path: ["highlights"], message: `« ${missing} » ne figure pas tel quel dans la citation.` });
  });

export type QuoteInput = z.input<typeof quoteSchema>;
export type QuoteValues = z.output<typeof quoteSchema>;

export function slugify(input: string) {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const glossarySchema = z.object({
  term: z.string().trim().min(2, "2 caractères minimum.").max(80, "80 caractères maximum."),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,80}$/, "Uniquement des lettres minuscules, chiffres et tirets."),
  simpleDefinition: z.string().trim().min(10, "10 caractères minimum.").max(600, "600 caractères maximum."),
  detailedExplanation: z.string().trim().max(4000).default(""),
  example: z.string().trim().max(2000).default(""),
  brvmApplication: z.string().trim().max(2000).default(""),
  /** Termes liés séparés par des virgules */
  relatedTerms: z
    .union([z.string(), z.array(z.string())])
    .default("")
    .transform((v) =>
      [...new Set((Array.isArray(v) ? v : v.split(",")).map((s) => s.trim().slice(0, 80)).filter(Boolean))].slice(0, 12),
    ),
  showEbookPromo: z.boolean(),
  isPublished: z.boolean(),
});

export type GlossaryInput = z.input<typeof glossarySchema>;
export type GlossaryValues = z.output<typeof glossarySchema>;

export const videoSchema = z
  .object({
    url: z.string().trim().min(1, "Collez le lien de la vidéo.").max(500, "500 caractères maximum."),
    title: z.string().trim().min(3, "3 caractères minimum.").max(160, "160 caractères maximum."),
    publishedOn: isoDate,
    isActive: z.boolean(),
  })
  .transform((v, ctx) => {
    const platform = detectVideoPlatform(v.url);
    if (!platform) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "Lien https vers TikTok, YouTube, Facebook ou Instagram uniquement." });
      return z.NEVER;
    }
    return { ...v, platform };
  });

export type VideoInput = z.input<typeof videoSchema>;
export type VideoValues = z.output<typeof videoSchema>;
