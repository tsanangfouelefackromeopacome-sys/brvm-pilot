import { z } from "zod";
import { checkReceivedDividend } from "@/lib/finance/dividends";

const amount = (label: string) =>
  z.coerce
    .number({ message: `${label} : nombre attendu.` })
    .refine((v) => Number.isFinite(v) && v >= 0, `${label} : valeur positive ou nulle.`)
    .refine((v) => v <= 10_000_000_000, `${label} : valeur trop élevée.`);

export const dividendPaymentSchema = z
  .object({
    securityId: z.uuid({ message: "Choisissez une société." }),
    dividendId: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .pipe(z.uuid().nullable()),
    portfolioId: z
      .string()
      .nullish()
      .transform((v) => (v ? v : null))
      .pipe(z.uuid().nullable()),
    paymentDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
      .refine((d) => d <= new Date().toISOString().slice(0, 10), "Un dividende perçu ne peut pas être daté dans le futur."),
    sharesHeld: z.coerce.number({ message: "Nombre attendu." }).int("Nombre entier attendu.").positive("Doit être supérieur à 0.").max(100_000_000),
    grossAmount: amount("Montant brut"),
    withholdingTax: amount("Retenue"),
    netAmount: amount("Montant net"),
    notes: z.string().trim().max(500, "500 caractères maximum.").nullish().transform((v) => (v ? v : null)),
  })
  .superRefine((v, ctx) => {
    const err = checkReceivedDividend(v.grossAmount, v.withholdingTax, v.netAmount);
    if (err) ctx.addIssue({ code: "custom", path: ["netAmount"], message: err });
  });

export type DividendPaymentInput = z.input<typeof dividendPaymentSchema>;
export type DividendPaymentValues = z.output<typeof dividendPaymentSchema>;
