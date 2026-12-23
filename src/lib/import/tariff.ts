import { z } from "zod";
import type { FeeSchedule } from "@/lib/finance/fees";

/**
 * Lecture par l'IA d'une fiche de tarification de SGI (ou d'un avis d'opéré, d'où l'on déduit le
 * taux réellement payé). Rien n'est deviné : un taux absent reste vide et l'utilisateur complète.
 */

export const tariffSheetSchema = z.object({
  type_document: z.enum(["grille_tarifaire", "avis_opere", "autre"]),
  nom_sgi: z.string().nullable(),
  date_document: z.string().nullable(),
  courtage_achat_pct: z.number().nullable(),
  courtage_vente_pct: z.number().nullable(),
  courtage_minimum_fcfa: z.number().nullable(),
  taxe_sur_courtage_pct: z.number().nullable(),
  commissions_brvm_dcbr_incluses: z.boolean().nullable(),
  taux_global_pct: z.number().nullable(),
  montant_brut_operation: z.number().nullable(),
  total_frais_operation: z.number().nullable(),
  remarques: z.string().nullable(),
});

export type TariffSheet = z.infer<typeof tariffSheetSchema>;

export const TARIFF_SHEET_INSTRUCTIONS = `Tu lis un document d'une SGI (société de gestion et d'intermédiation) de la BRVM : soit sa grille tarifaire, soit un avis d'opéré (compte rendu d'un achat ou d'une vente d'actions).
Règles :
- N'invente rien. Une information absente du document vaut null.
- Les taux sont en pourcentage du montant de la transaction : « 1,00 % » donne 1 ; « 0,75 % » donne 0.75.
- courtage_achat_pct / courtage_vente_pct : commission de courtage de la SGI sur les actions (même valeur pour les deux si la grille ne distingue pas). S'il existe plusieurs tranches selon le montant, donne la tranche des plus petits montants et décris les tranches dans remarques.
- commissions_brvm_dcbr_incluses : false si la grille ajoute à part les commissions de la BRVM (0,2 %) et du DC/BR (0,1 %) (souvent écrit « 0,30 % BRVM ») ; true si le taux de la SGI les inclut ; null si le document ne le dit pas.
- taxe_sur_courtage_pct : taxe appliquée au courtage (TVA, TAF, TOB…) si un taux est indiqué.
- taux_global_pct : seulement si le document donne un taux unique « tout compris ».
- Pour un avis d'opéré : montant_brut_operation = quantité × cours (avant frais), total_frais_operation = total des commissions, frais et taxes de l'opération.
- date_document au format AAAA-MM-JJ si elle figure sur le document.
- type_document « autre » si ce n'est ni une grille tarifaire ni un avis d'opéré.`;

export interface TariffReading {
  brokerName: string | null;
  schedule: FeeSchedule | null;
  documentDate: string | null;
  notes: string[];
}

const validRate = (v: number | null | undefined, max = 10) => (v != null && Number.isFinite(v) && v >= 0 && v < max ? Math.round(v * 10_000) / 10_000 : null);
const validDate = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) ? d : null);

/** Transforme la lecture de l'IA en tarif utilisable (contrôles de vraisemblance). */
export function interpretTariffSheet(t: TariffSheet): TariffReading {
  const notes: string[] = [];
  if (t.remarques?.trim()) notes.push(t.remarques.trim().slice(0, 300));
  const base = { brokerName: t.nom_sgi?.trim().slice(0, 120) || null, documentDate: validDate(t.date_document) };
  if (t.type_document === "autre") return { ...base, schedule: null, notes: ["Ce document ne semble être ni une grille tarifaire ni un avis d'opéré.", ...notes] };

  // Avis d'opéré : taux réellement payé = total des frais ÷ montant brut
  if (t.type_document === "avis_opere" && t.montant_brut_operation && t.total_frais_operation != null && t.montant_brut_operation > 0) {
    const rate = validRate((t.total_frais_operation / t.montant_brut_operation) * 100);
    if (rate !== null) {
      const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} FCFA`;
      notes.unshift(`Taux déduit de l'avis d'opéré : frais ${fcfa(t.total_frais_operation)} pour ${fcfa(t.montant_brut_operation)} d'opération.`);
      return { ...base, schedule: { mode: "global", buyPct: rate, sellPct: rate, minCommission: null, taxPct: 0 }, notes };
    }
  }

  const buy = validRate(t.courtage_achat_pct);
  const sell = validRate(t.courtage_vente_pct);
  if (buy !== null || sell !== null) {
    if (t.commissions_brvm_dcbr_incluses === null) notes.push("La grille ne précise pas si les commissions BRVM (0,2 %) et DC/BR (0,1 %) sont incluses : elles sont ajoutées en plus, comme sur la plupart des grilles.");
    return {
      ...base,
      schedule: {
        mode: "detail",
        buyPct: buy ?? sell!,
        sellPct: sell ?? buy!,
        minCommission: t.courtage_minimum_fcfa != null && t.courtage_minimum_fcfa >= 0 && t.courtage_minimum_fcfa < 10_000_000 ? Math.round(t.courtage_minimum_fcfa) : null,
        taxPct: validRate(t.taxe_sur_courtage_pct, 50) ?? 0,
        marketFeesIncluded: t.commissions_brvm_dcbr_incluses === true,
      },
      notes,
    };
  }
  const global = validRate(t.taux_global_pct);
  if (global !== null) return { ...base, schedule: { mode: "global", buyPct: global, sellPct: global, minCommission: null, taxPct: 0 }, notes };
  return { ...base, schedule: null, notes: ["Aucun taux de courtage lisible sur ce document : saisissez votre taux.", ...notes] };
}
