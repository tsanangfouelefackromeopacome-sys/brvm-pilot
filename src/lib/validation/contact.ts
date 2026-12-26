import { z } from "zod";

export const CONTACT_SUBJECTS = [
  { code: "question", label: "Question sur la plateforme" },
  { code: "compte", label: "Mon compte" },
  { code: "abonnement", label: "Abonnement et paiement" },
  { code: "donnees_personnelles", label: "Données personnelles" },
  { code: "partenariat", label: "Partenariat" },
  { code: "autre", label: "Autre" },
] as const;

export const CONTACT_SUBJECT_LABEL: Record<string, string> = Object.fromEntries(CONTACT_SUBJECTS.map((s) => [s.code, s.label]));

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(80, "80 caractères maximum."),
  email: z.string().trim().max(200, "200 caractères maximum.").email("Adresse e-mail invalide."),
  subject: z.enum(["question", "compte", "abonnement", "donnees_personnelles", "partenariat", "autre"], "Choisissez un objet."),
  message: z.string().trim().min(20, "Votre message doit contenir au moins 20 caractères.").max(3000, "3 000 caractères maximum."),
  /** Champ piège invisible : rempli uniquement par les robots */
  website: z.string().max(200).optional(),
});

export type ContactInput = z.input<typeof contactSchema>;
export type ContactValues = z.output<typeof contactSchema>;

/** Réponse écrite depuis l'administration (Administration > Messages). */
export const contactReplySchema = z.object({
  messageId: z.uuid("Message invalide."),
  subject: z.string().trim().min(2, "Indiquez un objet.").max(200, "200 caractères maximum."),
  body: z.string().trim().min(10, "Votre réponse doit contenir au moins 10 caractères.").max(8000, "8 000 caractères maximum."),
  /** Signature pré-remplie et modifiable avant chaque envoi */
  signature: z.object({
    name: z.string().trim().min(2, "Indiquez le service qui répond.").max(80, "80 caractères maximum."),
    title: z.string().trim().max(80, "80 caractères maximum."),
    phone: z
      .string()
      .trim()
      .max(30, "30 caractères maximum.")
      .regex(/^[+\d\s().-]*$/, "Chiffres, espaces et + uniquement."),
  }),
  /** Citer le message d'origine sous la réponse */
  quoteOriginal: z.boolean(),
  /** Passer le message en « Traité » après l'envoi */
  markHandled: z.boolean(),
});

export type ContactReplyInput = z.input<typeof contactReplySchema>;
export type ContactReplyValues = z.output<typeof contactReplySchema>;
