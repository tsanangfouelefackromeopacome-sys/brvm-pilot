import { z } from "zod";

export const COURSE_CATEGORY_CODES = [
  "comprendre_brvm",
  "debuter_bourse",
  "comprendre_actions",
  "comprendre_dividendes",
  "lire_etats_financiers",
  "analyser_entreprise",
  "construire_portefeuille",
  "gerer_risques",
  "sgi_opcvm",
  "comprendre_obligations",
  "psychologie_investisseur",
  "suivre_information",
  "methode_fondateur",
] as const;

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9-]{2,80}$/, "Identifiant d'URL : lettres minuscules, chiffres et tirets (2 à 80).");

const position = z.coerce.number().int("Nombre entier.").min(0, "0 minimum.").max(999, "999 maximum.");

const optionalHttps = (message: string, allowPath = false) =>
  z
    .string()
    .trim()
    .max(500, "500 caractères maximum.")
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\/\S+$/i.test(v) || (allowPath && /^\/[\w./-]+$/.test(v)), message);

export const courseSchema = z.object({
  title: z.string().trim().min(3, "3 caractères minimum.").max(160, "160 caractères maximum."),
  slug,
  category: z.enum(COURSE_CATEGORY_CODES, "Choisissez une catégorie."),
  level: z.enum(["debutant", "intermediaire", "avance"], "Choisissez un niveau."),
  summary: z.string().trim().max(400, "400 caractères maximum."),
  isPremium: z.boolean(),
  isPublished: z.boolean(),
  position,
});
export type CourseInput = z.input<typeof courseSchema>;
export type CourseValues = z.output<typeof courseSchema>;

export const lessonSchema = z.object({
  title: z.string().trim().min(2, "2 caractères minimum.").max(160, "160 caractères maximum."),
  slug,
  moduleId: z
    .string()
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.uuid().safeParse(v).success, "Module invalide."),
  content: z.string().max(20000, "20 000 caractères maximum."),
  videoUrl: optionalHttps("Lien https requis (YouTube et Vimeo sont intégrés dans la leçon)."),
  pdfUrl: optionalHttps("Lien https ou chemin commençant par /", true),
  durationMinutes: z.coerce.number().int("Nombre entier.").min(1, "1 minute minimum.").max(600, "600 minutes maximum."),
  position,
  isPublished: z.boolean(),
});
export type LessonInput = z.input<typeof lessonSchema>;
export type LessonValues = z.output<typeof lessonSchema>;

export const quizSchema = z.object({
  title: z.string().trim().min(3, "3 caractères minimum.").max(160, "160 caractères maximum."),
  description: z.string().trim().max(500, "500 caractères maximum."),
  passScore: z.coerce.number().int().min(0, "0 minimum.").max(100, "100 maximum."),
  isPublished: z.boolean(),
});
export type QuizInput = z.input<typeof quizSchema>;
export type QuizValues = z.output<typeof quizSchema>;

/** Réponses saisies une par ligne dans le formulaire ; le serveur reçoit le tableau. */
const options = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split("\n")).map((o) => o.trim()).filter(Boolean))
  .refine((a) => a.length >= 2 && a.length <= 6, "Entre 2 et 6 réponses (une par ligne).")
  .refine((a) => a.every((o) => o.length <= 200), "200 caractères maximum par réponse.")
  .refine((a) => new Set(a.map((o) => o.toLowerCase())).size === a.length, "Deux réponses sont identiques.");

export const questionSchema = z
  .object({
    question: z.string().trim().min(5, "5 caractères minimum.").max(500, "500 caractères maximum."),
    options,
    /** Numéro de la bonne réponse, à partir de 1 */
    correctNumber: z.coerce.number().int("Nombre entier.").min(1, "1 minimum."),
    explanation: z.string().trim().max(1000, "1 000 caractères maximum."),
    position,
  })
  .refine((v) => v.correctNumber <= v.options.length, { path: ["correctNumber"], message: "Ce numéro ne correspond à aucune réponse." });
export type QuestionInput = z.input<typeof questionSchema>;
export type QuestionValues = z.output<typeof questionSchema>;
