import { z } from "zod";

const rate = (label: string) =>
  z.coerce
    .number({ message: `${label} : nombre attendu.` })
    .refine((v) => Number.isFinite(v) && v >= 0 && v < 10, `${label} : entre 0 et 10 %.`)
    .transform((v) => Math.round(v * 10_000) / 10_000);

/** Tarif de courtage (personnel ou grille officielle d'une SGI). */
export const feeScheduleSchema = z.object({
  mode: z.enum(["global", "detail"]),
  buyPct: rate("Taux à l'achat"),
  sellPct: rate("Taux à la vente"),
  minCommission: z.coerce
    .number()
    .min(0, "Minimum : valeur positive.")
    .max(10_000_000, "Minimum trop élevé.")
    .nullish()
    .transform((v) => (v ? Math.round(v * 100) / 100 : null)),
  taxPct: z.coerce
    .number()
    .min(0, "Taxe : valeur positive.")
    .max(50, "Taxe : 50 % au maximum.")
    .nullish()
    .transform((v) => v ?? 0),
  marketFeesIncluded: z.boolean().optional().default(false),
});

const brokerName = z
  .string()
  .trim()
  .min(2, "Indiquez le nom de votre SGI.")
  .max(80, "80 caractères maximum.")
  .regex(/^[^<>]*$/, "Caractères non autorisés.");

export const myTariffSchema = feeScheduleSchema.extend({
  brokerName,
  source: z.enum(["saisie", "fiche_importee"]),
  isDefault: z.boolean().optional().default(false),
});

export const brokerTariffSchema = feeScheduleSchema.extend({
  marketActorId: z.uuid({ message: "Choisissez la SGI." }),
  sourceLabel: z.string().trim().min(3, "Indiquez la source (document de la SGI).").max(200),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https:\/\//i.test(v), "Lien en https:// attendu.")
    .nullish()
    .transform((v) => v || null),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .or(z.literal(""))
    .transform((v) => v || null),
  note: z.string().trim().max(300).nullish().transform((v) => v || null),
  commissionIsMax: z.boolean().optional().default(false),
  pricesExclTax: z.boolean().optional().default(false),
});

export type MyTariffInput = z.input<typeof myTariffSchema>;
export type BrokerTariffInput = z.input<typeof brokerTariffSchema>;
