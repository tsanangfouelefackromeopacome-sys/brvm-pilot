import { z } from "zod";

const todayUTC = () => new Date().toISOString().slice(0, 10);

export const cashMovementSchema = z
  .object({
    portfolioId: z.uuid({ message: "Choisissez un portefeuille." }),
    kind: z.enum(["solde_depart", "depot", "retrait", "frais"], {
      message: "Choisissez le type de mouvement.",
    }),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
      .refine(
        (d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)),
        "Date invalide.",
      )
      .refine(
        (d) => d >= "1998-09-16",
        "La BRVM a démarré ses activités en septembre 1998.",
      )
      .refine(
        (d) => d <= todayUTC(),
        "La date ne peut pas être dans le futur.",
      ),
    amount: z.coerce
      .number({ message: "Montant : nombre attendu." })
      .refine((v) => Number.isFinite(v), "Montant : nombre attendu.")
      .refine((v) => v >= 0, "Le montant doit être positif.")
      .refine((v) => v <= 1_000_000_000_000, "Montant trop élevé.")
      .refine(
        (v) => Math.round(v * 100) === Math.round(v * 100 * 1e6) / 1e6,
        "2 décimales maximum.",
      ),
    notes: z
      .string()
      .trim()
      .max(500, "500 caractères maximum.")
      .regex(/^[^<>]*$/, "Caractères non autorisés.")
      .nullish()
      .transform((v) => (v ? v : null)),
  })
  .refine((v) => v.amount > 0 || v.kind === "solde_depart", {
    path: ["amount"],
    message: "Le montant doit être supérieur à 0.",
  });

export type CashMovementInput = z.input<typeof cashMovementSchema>;
export type CashMovementValues = z.output<typeof cashMovementSchema>;
