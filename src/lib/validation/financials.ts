import { z } from "zod";

/** Les états financiers sont souvent publiés en milliers ou en millions de FCFA. */
export const AMOUNT_UNITS = {
  fcfa: 1,
  milliers: 1_000,
  millions: 1_000_000,
} as const;
export type AmountUnit = keyof typeof AMOUNT_UNITS;

/** Montant saisi dans l'unité du document → FCFA entiers (null si vide). */
export function toFcfa(value: number | null, unit: AmountUnit) {
  return value === null ? null : Math.round(value * AMOUNT_UNITS[unit]);
}

const optionalAmount = (label: string, { signed = false } = {}) =>
  z.preprocess(
    (v) =>
      typeof v === "string"
        ? v.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".") === ""
          ? null
          : v.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")
        : v,
    z.coerce
      .number({ message: `${label} : nombre attendu.` })
      .refine((v) => Number.isFinite(v), `${label} : nombre attendu.`)
      .refine((v) => signed || v >= 0, `${label} : valeur positive attendue.`)
      .refine((v) => Math.abs(v) < 1e16, `${label} : valeur trop élevée.`)
      .nullable(),
  );

export const financialsSchema = z
  .object({
    companyId: z.uuid({ message: "Choisissez une société." }),
    fiscalYear: z.coerce
      .number({ message: "Exercice : année attendue." })
      .int("Exercice : année attendue.")
      .min(1998, "Exercice : 1998 ou après.")
      .refine(
        (y) => y <= new Date().getUTCFullYear(),
        "Exercice : pas d'année future.",
      ),
    unit: z.enum(["fcfa", "milliers", "millions"], {
      message: "Choisissez l'unité du document.",
    }),
    revenue: optionalAmount("Chiffre d'affaires"),
    netIncome: optionalAmount("Résultat net", { signed: true }),
    equity: optionalAmount("Capitaux propres", { signed: true }),
    sharesOutstanding: z.preprocess(
      (v) =>
        typeof v === "string"
          ? v.replace(/[\s\u00a0\u202f]/g, "") === ""
            ? null
            : v.replace(/[\s\u00a0\u202f]/g, "")
          : v,
      z.coerce
        .number({ message: "Nombre d'actions : nombre entier attendu." })
        .int("Nombre d'actions : nombre entier attendu.")
        .positive("Nombre d'actions : supérieur à 0.")
        .max(1e12)
        .nullable(),
    ),
    sourceLabel: z
      .string()
      .trim()
      .min(
        3,
        "Indiquez le document (ex. Rapport annuel 2025, comptes consolidés).",
      )
      .max(200, "200 caractères maximum.")
      .regex(/^[^<>]*$/, "Caractères non autorisés."),
    sourceUrl: z
      .string()
      .trim()
      .url("Lien invalide.")
      .regex(
        /^https?:\/\//i,
        "Le lien doit commencer par http:// ou https://.",
      ),
  })
  .refine(
    (v) => v.revenue !== null || v.netIncome !== null || v.equity !== null,
    { path: ["revenue"], message: "Saisissez au moins un montant." },
  );

export type FinancialsInput = z.input<typeof financialsSchema>;
export type FinancialsValues = z.output<typeof financialsSchema>;
