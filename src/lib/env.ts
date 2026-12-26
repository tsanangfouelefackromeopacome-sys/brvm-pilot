import "server-only";
import { z } from "zod";

/**
 * Lecture et validation des variables d'environnement côté serveur.
 * Ce module ne doit JAMAIS être importé dans un composant client
 * (garanti par `server-only`).
 */
const serverSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  SUPABASE_SECRET_KEY: z.string().optional(),
  AI_PROVIDER: z.enum(["anthropic", "aucun"]).default("anthropic"),
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("claude-haiku-5-5"),
  /** Effort de l'assistant : low = le plus rapide et le moins coûteux */
  AI_EFFORT: z.enum(["low", "medium", "high"]).default("low"),
  AI_DAILY_LIMIT_FREE: z.coerce.number().int().positive().default(10),
  AI_DAILY_LIMIT_ESSENTIEL: z.coerce.number().int().positive().default(15),
  AI_DAILY_LIMIT_PREMIUM: z.coerce.number().int().positive().default(60),
  // boc : Bulletin Officiel de la Cote publié par la BRVM (gratuit) ; brvm_officiel : flux licencié
  MARKET_DATA_PROVIDER: z.enum(["demo", "boc", "brvm_officiel"]).default("demo"),
  BRVM_DATA_API_URL: z.string().optional(),
  BRVM_DATA_API_KEY: z.string().optional(),
  PAYMENT_PROVIDER: z.enum(["lien_externe"]).default("lien_externe"),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  /** Instructions de paiement Mobile Money affichées aux utilisateurs (numéros, bénéficiaire) */
  PAYMENT_INSTRUCTIONS: z.string().max(1000).optional(),
  /** Boutique Chariow : clé API (lecture des ventes, droit « sales.read ») et secret de signature des Pulses */
  CHARIOW_API_KEY: z.string().optional(),
  CHARIOW_PULSE_SECRET: z.string().optional(),
  EMAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
  EMAIL_FROM: z.string().default("BRVM PILOT <no-reply@example.com>"),
  /** Adresse qui reçoit les réponses aux e-mails envoyés (l'expéditeur est une adresse « noreply ») */
  EMAIL_REPLY_TO: z.string().email().optional(),
  /** Expéditeur des réponses écrites depuis l'administration (ex. « BRVM PILOT <support@brvmpilot.com> ») ; à défaut EMAIL_FROM */
  EMAIL_SUPPORT_FROM: z.string().max(200).optional(),
  /** Expéditeur des réponses de communication générale (ex. « BRVM PILOT <contact@brvmpilot.com> ») ; à défaut construit avec EMAIL_REPLY_TO */
  EMAIL_CONTACT_FROM: z.string().max(200).optional(),
  RESEND_API_KEY: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  /** Vidéothèque BRVM : clé de l'API YouTube Data v3 (recherche « BRVM »). Sans clé : flux RSS des chaînes suivies. */
  YOUTUBE_API_KEY: z.string().optional(),
  // « desactives » : aucun e-mail d'authentification (inscription sans confirmation,
  // pas de réinitialisation par e-mail). À aligner avec Supabase (Confirm email).
  AUTH_EMAILS: z.enum(["actifs", "desactives"]).default("actifs"),
  /** Identité de l'éditeur (mentions légales) — jamais inventée : vide = « à compléter » */
  LEGAL_PUBLISHER_NAME: z.string().max(200).optional(),
  LEGAL_PUBLISHER_DETAILS: z.string().max(300).optional(),
  LEGAL_ADDRESS: z.string().max(300).optional(),
  LEGAL_CONTACT_EMAIL: z.string().email().optional(),
  LEGAL_PUBLICATION_DIRECTOR: z.string().max(200).optional(),
  LEGAL_HOSTING: z.string().max(500).optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(
    Object.fromEntries(
      Object.entries(process.env).map(([k, v]) => [k, v === "" ? undefined : v]),
    ),
  );
  if (!parsed.success) {
    const champs = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Configuration invalide : vérifiez les variables d'environnement (${champs}).`);
  }
  cached = parsed.data;
  return cached;
}
