import { z } from "zod";

/**
 * Deux adresses, deux rôles :
 * - support@ : assistance utilisateurs (connexion, abonnement, paiement, fonctionnalités, réclamations) ;
 * - contact@ : communication générale (renseignements, partenariats, demandes institutionnelles).
 */
export type Mailbox = "support" | "contact";

export const MAILBOXES: Record<Mailbox, { label: string; topics: readonly string[] }> = {
  support: {
    label: "Assistance utilisateurs",
    topics: [
      "Les problèmes de connexion",
      "Les difficultés liées aux abonnements",
      "Les problèmes de paiement",
      "Les questions sur les fonctionnalités",
      "Les réclamations et demandes d'assistance",
    ],
  },
  contact: {
    label: "Communication générale",
    topics: [
      "Les demandes de renseignements",
      "Les propositions de partenariat",
      "Les collaborations commerciales",
      "Les demandes institutionnelles",
      "Les relations avec les entreprises et les investisseurs",
    ],
  },
};

/** Objets du formulaire, rangés par adresse qui les traite (l'ordre est celui du formulaire). */
export const CONTACT_SUBJECTS = [
  { code: "question", label: "Question sur une fonctionnalité", mailbox: "support" },
  { code: "compte", label: "Connexion et compte", mailbox: "support" },
  { code: "abonnement", label: "Abonnement et paiement", mailbox: "support" },
  { code: "reclamation", label: "Réclamation ou demande d'assistance", mailbox: "support" },
  { code: "autre", label: "Demande de renseignements", mailbox: "contact" },
  { code: "partenariat", label: "Partenariat ou collaboration commerciale", mailbox: "contact" },
  { code: "institutionnel", label: "Demande institutionnelle (entreprise, investisseur)", mailbox: "contact" },
  { code: "donnees_personnelles", label: "Données personnelles", mailbox: "contact" },
] as const satisfies readonly { code: string; label: string; mailbox: Mailbox }[];

export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]["code"];

export const CONTACT_SUBJECT_LABEL: Record<string, string> = Object.fromEntries(CONTACT_SUBJECTS.map((s) => [s.code, s.label]));

/** Adresse qui traite un objet (assistance par défaut pour un objet inconnu). */
export function mailboxOf(subject: string): Mailbox {
  return CONTACT_SUBJECTS.find((s) => s.code === subject)?.mailbox ?? "support";
}

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(80, "80 caractères maximum."),
  email: z.string().trim().max(200, "200 caractères maximum.").email("Adresse e-mail invalide."),
  subject: z.enum(CONTACT_SUBJECTS.map((s) => s.code) as [ContactSubject, ...ContactSubject[]], "Choisissez un objet."),
  message: z.string().trim().min(20, "Votre message doit contenir au moins 20 caractères.").max(3000, "3 000 caractères maximum."),
  /** Champ piège invisible : rempli uniquement par les robots */
  website: z.string().max(200).optional(),
});

export type ContactInput = z.input<typeof contactSchema>;
export type ContactValues = z.output<typeof contactSchema>;

/** Réponse écrite depuis l'administration (Administration > Messages). */
export const contactReplySchema = z.object({
  messageId: z.uuid("Message invalide."),
  /** Adresse d'envoi : support@ (assistance) ou contact@ (communication générale) */
  mailbox: z.enum(["support", "contact"], "Choisissez l'adresse d'envoi."),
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
