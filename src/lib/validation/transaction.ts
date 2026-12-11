import { z } from "zod";

/** Date du jour (UTC = heure d'Abidjan, GMT) au format AAAA-MM-JJ. */
function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

const money = (label: string, { allowZero = false } = {}) =>
  z.coerce
    .number({ message: `${label} : nombre attendu.` })
    .refine((v) => Number.isFinite(v), `${label} : nombre attendu.`)
    .refine((v) => (allowZero ? v >= 0 : v > 0), allowZero ? `${label} : valeur positive ou nulle.` : `${label} : doit être supérieur à 0.`)
    .refine((v) => v <= 1_000_000_000, `${label} : valeur trop élevée.`)
    .refine((v) => Math.round(v * 100) === Math.round(v * 100 * 1e6) / 1e6, `${label} : 2 décimales maximum.`);

export const transactionSchema = z.object({
  portfolioId: z.uuid({ message: "Portefeuille invalide." }),
  securityId: z.uuid({ message: "Choisissez une société." }),
  side: z.enum(["achat", "vente"], { message: "Choisissez achat ou vente." }),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
    .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "Date invalide.")
    .refine((d) => d >= "1998-09-16", "La BRVM a démarré ses activités en septembre 1998.")
    .refine((d) => d <= todayUTC(), "La date ne peut pas être dans le futur."),
  quantity: z.coerce
    .number({ message: "Quantité : nombre attendu." })
    .int("La quantité doit être un nombre entier d'actions.")
    .positive("La quantité doit être supérieure à 0.")
    .max(100_000_000, "Quantité trop élevée."),
  unitPrice: money("Prix unitaire"),
  fees: money("Frais", { allowZero: true }),
  broker: z
    .string()
    .trim()
    .max(80, "80 caractères maximum.")
    .regex(/^[^<>]*$/, "Caractères non autorisés.")
    .nullish()
    .transform((v) => (v ? v : null)),
  notes: z
    .string()
    .trim()
    .max(1000, "1 000 caractères maximum.")
    .nullish()
    .transform((v) => (v ? v : null)),
});

export type TransactionInput = z.input<typeof transactionSchema>;
export type TransactionValues = z.output<typeof transactionSchema>;

/** Montant brut (hors frais) et montant total d'une opération. */
export function transactionAmounts(side: "achat" | "vente", quantity: number, unitPrice: number, fees: number) {
  const gross = Math.round(quantity * unitPrice * 100) / 100;
  const total = side === "achat" ? gross + fees : gross - fees;
  return { gross, total: Math.round(total * 100) / 100 };
}

export const portfolioNameSchema = z.object({
  name: z.string().trim().min(1, "Nom requis.").max(80, "80 caractères maximum.").regex(/^[^<>]*$/, "Caractères non autorisés."),
});
