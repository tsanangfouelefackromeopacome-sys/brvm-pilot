import { z } from "zod";

/**
 * Avis officiel de paiement de dividendes de la BRVM (PDF scanné, lu par l'IA).
 * L'avis précise ce que le tableau de brvm.org ne dit pas toujours : si le montant est
 * BRUT ou NET, le taux d'IRVM (personnes physiques / morales) et la date de fermeture des
 * registres. Exemple : avis n° 231-2026 (Société Générale CI) : « 2 606 FCFA par action
 * (IRVM applicable de 12 % pour les personnes physiques et 10 % pour les personnes morales) »
 * → montant brut, alors que le tableau de brvm.org l'affiche dans la colonne « net ».
 */

const isoDate = z.string().nullable().describe("Date au format AAAA-MM-JJ, ou null si absente de l'avis");

export const dividendNoticeSchema = z.object({
  est_avis_de_paiement_de_dividendes: z.boolean().describe("true si le document est bien un avis de paiement de dividendes"),
  societe: z.string().describe("Nom de la société tel qu'écrit dans l'avis"),
  exercice: z.number().int().nullable().describe("Exercice comptable concerné (ex. 2025)"),
  montant_par_action: z.number().nullable().describe("Montant du dividende par action annoncé, tel qu'écrit (nombre, sans unité)"),
  devise: z.enum(["FCFA", "USD", "EUR", "autre"]).nullable().describe("Monnaie du montant annoncé"),
  nature_du_montant: z
    .enum(["brut", "net", "non_precise"])
    .describe("« net » si l'avis écrit « net » ; « brut » si l'avis écrit « brut » ou indique un taux d'IRVM applicable à ce montant ; sinon « non_precise »"),
  montant_brut: z.number().nullable().describe("Montant brut par action s'il est écrit dans l'avis"),
  montant_net: z.number().nullable().describe("Montant net par action s'il est écrit dans l'avis"),
  irvm_personnes_physiques_pct: z.number().nullable().describe("Taux d'IRVM pour les personnes physiques, en %, s'il est écrit"),
  irvm_personnes_morales_pct: z.number().nullable().describe("Taux d'IRVM pour les personnes morales, en %, s'il est écrit"),
  contre_valeur_fcfa: z.number().nullable().describe("Contre-valeur en FCFA par action si le montant est dans une autre monnaie et que l'avis la donne"),
  date_paiement: isoDate,
  date_ex_dividende: isoDate,
  date_fermeture_registres: isoDate,
});

export type DividendNotice = z.infer<typeof dividendNoticeSchema>;

export const DIVIDEND_NOTICE_INSTRUCTIONS = `Ce document est un avis officiel de la Bourse Régionale des Valeurs Mobilières (BRVM).
Lis-le et remplis les champs demandés.
Règles :
- Recopie uniquement ce qui est écrit dans l'avis. N'invente rien, ne calcule rien : un champ absent vaut null.
- Les montants sont des nombres (ex. « 1 740 FCFA » → 1740 ; « 158,8270 » → 158.827).
- nature_du_montant : « net » seulement si l'avis écrit « net » pour ce montant ; « brut » si l'avis écrit « brut » ou s'il indique un taux d'IRVM applicable à ce montant ; sinon « non_precise ».
- Les taux d'IRVM sont en pourcentage (ex. 12 pour 12 %).
- Les dates sont au format AAAA-MM-JJ.`;

export interface NoticeAmounts {
  gross: number | null;
  net: number | null;
  /** Taux d'IRVM des personnes physiques (%) */
  rate: number | null;
  /** Contre-valeur FCFA trouvée pour un montant en devise */
  fromForeignCurrency: boolean;
  recordDate: string | null;
  exDate: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (s: string | null) => (s && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? s : null);
const positive = (n: number | null | undefined) => (n != null && Number.isFinite(n) && n > 0 ? n : null);
/** Deux montants égaux à 0,5 % près (arrondis de l'avis) */
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.005);

/**
 * Applique la lecture de l'avis à la ligne publiée sur brvm.org.
 * `pageAmount` : montant de la colonne « net » du tableau de brvm.org (null s'il n'est pas en FCFA).
 * Retourne null si l'avis ne correspond pas (autre document, exercice ou montant différent) :
 * la ligne garde alors les valeurs du tableau, rien n'est deviné.
 */
export function interpretNotice(notice: DividendNotice, row: { fiscalYear: number; pageAmount: number | null }): NoticeAmounts | null {
  if (!notice.est_avis_de_paiement_de_dividendes) return null;
  if (notice.exercice != null && notice.exercice !== row.fiscalYear) return null;
  const rateRaw = positive(notice.irvm_personnes_physiques_pct);
  const rate = rateRaw !== null && rateRaw < 60 ? rateRaw : null;

  let amount = positive(notice.montant_par_action);
  let fromForeignCurrency = false;
  if (notice.devise && notice.devise !== "FCFA") {
    amount = positive(notice.contre_valeur_fcfa);
    fromForeignCurrency = amount !== null;
  }
  let gross = notice.devise && notice.devise !== "FCFA" ? null : positive(notice.montant_brut);
  let net = notice.devise && notice.devise !== "FCFA" ? null : positive(notice.montant_net);
  if (amount !== null) {
    if (notice.nature_du_montant === "brut" && gross === null) gross = amount;
    else if (notice.nature_du_montant === "net" && net === null) net = amount;
    else if (notice.nature_du_montant === "non_precise" && gross === null && net === null) net = amount;
  }
  if (gross === null && net === null) return null;
  if (gross !== null && net !== null && net > gross) return null;

  // Contrôle avec le tableau de brvm.org : le montant affiché doit être l'un des deux
  if (row.pageAmount !== null) {
    const matches = (gross !== null && close(gross, row.pageAmount)) || (net !== null && close(net, row.pageAmount));
    if (!matches) return null;
  }
  return { gross, net, rate, fromForeignCurrency, recordDate: validIso(notice.date_fermeture_registres), exDate: validIso(notice.date_ex_dividende) };
}
