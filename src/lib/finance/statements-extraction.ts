/**
 * Lecture des états financiers annuels par l'IA : schéma de réponse, consignes, puis contrôles
 * de cohérence. Le résultat n'est qu'une PROPOSITION : un administrateur la compare au document
 * avant toute publication sur la fiche de la société.
 */
import { z } from "zod";

export const statementsSchema = z.object({
  contient_etats_financiers_annuels: z
    .boolean()
    .describe(
      "true si le document contient le compte de résultat et le bilan d'un exercice annuel complet",
    ),
  exercice: z
    .number()
    .int()
    .nullable()
    .describe("Exercice comptable des chiffres lus (ex. 2025)"),
  perimetre: z
    .enum(["sociaux", "consolides"])
    .nullable()
    .describe(
      "« consolides » pour les comptes du groupe, « sociaux » pour la société seule",
    ),
  unite: z
    .enum(["FCFA", "milliers", "millions", "milliards"])
    .nullable()
    .describe(
      "Unité des montants indiquée dans le document (« en millions de FCFA » → millions)",
    ),
  libelle_revenus: z
    .string()
    .nullable()
    .describe(
      "Intitulé exact de la ligne de revenus lue (ex. « Chiffre d'affaires », « Produit net bancaire »)",
    ),
  revenus: z
    .number()
    .nullable()
    .describe(
      "Montant de cette ligne pour l'exercice, dans l'unité du document",
    ),
  resultat_net: z
    .number()
    .nullable()
    .describe(
      "Résultat net de l'exercice (part du groupe pour des comptes consolidés), dans l'unité du document ; négatif en cas de perte",
    ),
  capitaux_propres: z
    .number()
    .nullable()
    .describe(
      "Total de la rubrique des capitaux propres au bilan de clôture, tel qu'écrit (format SYSCOHADA : ligne CP « Total capitaux propres et ressources assimilées » ; part du groupe pour des comptes consolidés), dans l'unité du document",
    ),
  subventions_investissement: z
    .number()
    .nullable()
    .describe(
      "Ligne « Subventions d'investissement » incluse dans ce total (CL au format SYSCOHADA), dans l'unité du document ; 0 si elle vaut 0, null si elle n'existe pas",
    ),
  provisions_reglementees: z
    .number()
    .nullable()
    .describe(
      "Ligne « Provisions réglementées » incluse dans ce total (CM au format SYSCOHADA), dans l'unité du document ; 0 si elle vaut 0, null si elle n'existe pas",
    ),
  nombre_actions: z
    .number()
    .int()
    .nullable()
    .describe(
      "Nombre d'actions composant le capital à la clôture, s'il est écrit",
    ),
  revenus_exercice_precedent: z
    .number()
    .nullable()
    .describe(
      "Même ligne de revenus pour l'exercice précédent (colonne N-1), dans l'unité du document",
    ),
  resultat_net_exercice_precedent: z
    .number()
    .nullable()
    .describe(
      "Résultat net de l'exercice précédent (colonne N-1), dans l'unité du document",
    ),
  pages: z
    .string()
    .nullable()
    .describe(
      "Pages du PDF où se trouvent le compte de résultat et le bilan (ex. « 4, 6 »)",
    ),
});

export type StatementsReading = z.infer<typeof statementsSchema>;

export const STATEMENTS_INSTRUCTIONS = `Ce document est publié par une société cotée à la Bourse Régionale des Valeurs Mobilières (BRVM).
Si il contient ses états financiers annuels (compte de résultat et bilan), lis les chiffres de l'exercice le plus récent (colonne N).
Règles :
- Recopie uniquement ce qui est écrit. N'invente rien et ne calcule rien : un chiffre absent vaut null.
- Garde les montants dans l'unité indiquée par le document (en-tête des tableaux : « en FCFA », « en milliers de FCFA », « en millions de FCFA ») et indique cette unité.
- Si le document présente à la fois des comptes consolidés et des comptes sociaux, lis les comptes consolidés.
- Revenus : la ligne « Chiffre d'affaires » ; pour une banque, « Produit net bancaire » ; pour une assurance, le total des primes ou du chiffre d'affaires. Recopie son intitulé exact.
- Résultat net : le résultat net de l'exercice (pour des comptes consolidés, la part du groupe si elle est donnée). Une perte est un nombre négatif.
- Capitaux propres : recopie le total de la rubrique des capitaux propres au bilan de clôture (au format SYSCOHADA, la ligne CP « Total capitaux propres et ressources assimilées » ; pour des comptes consolidés, la part du groupe si elle est donnée), puis, séparément, les lignes « Subventions d'investissement » et « Provisions réglementées » comprises dans ce total. Ne fais aucune soustraction.
- Nombre d'actions : seulement s'il est écrit (capital composé de N actions).
- Recopie aussi le chiffre d'affaires (ou PNB) et le résultat net de l'exercice précédent (colonne N-1), pour contrôle.
- Si le document n'est qu'un rapport d'activité, un communiqué ou un rapport des commissaires aux comptes sans les tableaux, mets contient_etats_financiers_annuels à false.`;

export const UNIT_FACTORS = {
  FCFA: 1,
  milliers: 1_000,
  millions: 1_000_000,
  milliards: 1_000_000_000,
} as const;

export interface PriorYear {
  revenue: number | null;
  netIncome: number | null;
}

export interface ProposalCheck {
  ok: boolean;
  /** Raison du refus quand ok = false (document sans états financiers, exercice inattendu…) */
  reason?: string;
  values?: {
    fiscalYear: number;
    scope: "sociaux" | "consolides" | null;
    revenueLabel: string | null;
    revenue: number | null;
    netIncome: number | null;
    /** Capitaux propres hors subventions d'investissement et provisions réglementées */
    equity: number | null;
    /** Total de la rubrique au bilan, et les deux lignes retirées */
    equityTotal: number | null;
    subsidies: number | null;
    regulatedProvisions: number | null;
    shares: number | null;
    unitLabel: string;
    pages: string | null;
  };
  warnings: string[];
}

const toFcfa = (v: number | null, factor: number) =>
  v === null || !Number.isFinite(v) ? null : Math.round(v * factor);
/** Deux montants égaux à 0,5 % près */
const near = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);

/**
 * Contrôles de cohérence sur la lecture de l'IA. `expectedYear` vient du titre du document ;
 * `prior` : chiffres déjà enregistrés pour l'exercice précédent ; `bocEps` : bénéfice par action
 * déduit du PER et du cours publiés par le BOC (si connus), pour repérer une erreur d'unité.
 */
export function checkStatements(
  r: StatementsReading,
  ctx: {
    expectedYear: number | null;
    prior?: PriorYear | null;
    bocEps?: number | null;
  },
): ProposalCheck {
  const warnings: string[] = [];
  if (!r.contient_etats_financiers_annuels)
    return {
      ok: false,
      reason: "Le document ne contient pas d'états financiers annuels.",
      warnings,
    };
  if (r.exercice === null)
    return { ok: false, reason: "Exercice non lu dans le document.", warnings };
  if (ctx.expectedYear !== null && r.exercice !== ctx.expectedYear)
    return {
      ok: false,
      reason: `Exercice lu (${r.exercice}) différent de celui du titre (${ctx.expectedYear}).`,
      warnings,
    };
  if (
    r.revenus === null &&
    r.resultat_net === null &&
    r.capitaux_propres === null
  )
    return { ok: false, reason: "Aucun chiffre lu.", warnings };
  if (!r.unite)
    return {
      ok: false,
      reason:
        "Unité des montants non lue : impossible de convertir sans risque.",
      warnings,
    };

  const f = UNIT_FACTORS[r.unite];
  const revenue = toFcfa(r.revenus, f);
  const netIncome = toFcfa(r.resultat_net, f);
  // Capitaux propres au sens strict : total de la rubrique moins les subventions d'investissement et
  // les provisions réglementées (ressources assimilées), soustraction faite par l'application
  const equityTotal = toFcfa(r.capitaux_propres, f);
  const subsidies = toFcfa(r.subventions_investissement, f);
  const regulatedProvisions = toFcfa(r.provisions_reglementees, f);
  const equity =
    equityTotal === null
      ? null
      : equityTotal - (subsidies ?? 0) - (regulatedProvisions ?? 0);
  if (
    equityTotal !== null &&
    subsidies === null &&
    regulatedProvisions === null
  )
    warnings.push(
      "Subventions et provisions réglementées non lues : capitaux propres = total de la rubrique.",
    );
  const shares =
    r.nombre_actions && r.nombre_actions > 0 ? r.nombre_actions : null;

  if (
    revenue !== null &&
    (revenue < 100_000_000 || revenue > 5_000_000_000_000)
  )
    warnings.push(
      "Revenus d'un ordre de grandeur inhabituel : vérifiez l'unité.",
    );
  if (revenue !== null && revenue <= 0)
    warnings.push("Revenus nuls ou négatifs.");
  if (revenue !== null && netIncome !== null && netIncome > revenue)
    warnings.push(
      "Résultat net supérieur aux revenus : vérifiez les lignes lues.",
    );
  if (equity !== null && equity <= 0)
    warnings.push("Capitaux propres nuls ou négatifs.");
  if (!r.perimetre)
    warnings.push("Comptes sociaux ou consolidés : non précisé.");
  if (!r.pages) warnings.push("Pages du document non indiquées.");

  // Exercice précédent : comparé aux chiffres déjà enregistrés
  if (ctx.prior) {
    const prevRevenue = toFcfa(r.revenus_exercice_precedent, f);
    const prevNet = toFcfa(r.resultat_net_exercice_precedent, f);
    if (
      ctx.prior.revenue !== null &&
      prevRevenue !== null &&
      !near(prevRevenue, ctx.prior.revenue)
    )
      warnings.push(
        "Revenus de l'exercice précédent différents de ceux déjà enregistrés.",
      );
    if (
      ctx.prior.netIncome !== null &&
      prevNet !== null &&
      !near(prevNet, ctx.prior.netIncome)
    )
      warnings.push(
        "Résultat de l'exercice précédent différent de celui déjà enregistré.",
      );
  }
  // Bénéfice par action comparé à celui du BOC (cours ÷ PER) : un écart d'un facteur 1 000 trahit une erreur d'unité
  if (ctx.bocEps && shares && netIncome !== null && netIncome > 0) {
    const ratio = netIncome / shares / ctx.bocEps;
    if (ratio > 1.5 || ratio < 0.67)
      warnings.push(
        "Bénéfice par action éloigné de celui du BOC (cours ÷ PER) : vérifiez l'unité, le nombre d'actions ou l'exercice.",
      );
  }

  return {
    ok: true,
    values: {
      fiscalYear: r.exercice,
      scope: r.perimetre,
      revenueLabel: r.libelle_revenus?.trim().slice(0, 80) || null,
      revenue,
      netIncome,
      equity,
      equityTotal,
      subsidies,
      regulatedProvisions,
      shares,
      unitLabel: r.unite === "FCFA" ? "FCFA" : `${r.unite} de FCFA`,
      pages: r.pages?.trim().slice(0, 80) || null,
    },
    warnings,
  };
}
