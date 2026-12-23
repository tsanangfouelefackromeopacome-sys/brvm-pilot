import { z } from "zod";
import { matchCompany, type CompanyRef } from "@/lib/news/official/companies";

/**
 * Import d'un relevé de SGI (relevé de portefeuille, historique des opérations, avis d'opéré)
 * lu par l'IA. Les lignes proposées sont toujours relues et corrigées par l'utilisateur avant
 * d'être ajoutées à son portefeuille ; rien n'est deviné (une valeur absente reste à compléter).
 */

export const statementSchema = z.object({
  type_document: z.enum(["releve_portefeuille", "historique_operations", "avis_opere", "autre"]),
  nom_sgi: z.string().nullable(),
  date_document: z.string().nullable(),
  lignes: z.array(
    z.object({
      nature: z.enum(["position", "achat", "vente"]),
      symbole: z.string().nullable(),
      libelle: z.string(),
      date: z.string().nullable(),
      quantite: z.number().nullable(),
      prix_unitaire: z.number().nullable(),
      frais: z.number().nullable(),
      montant: z.number().nullable(),
    }),
  ),
  lignes_ignorees: z.array(z.string()),
});

export type Statement = z.infer<typeof statementSchema>;

export const STATEMENT_INSTRUCTIONS = `Tu lis un document d'une SGI de la BRVM (Bourse régionale des valeurs mobilières, Afrique de l'Ouest) envoyé par un investisseur pour remplir son portefeuille : relevé de portefeuille (titres détenus), historique des opérations, ou avis d'opéré.
Règles :
- N'invente rien. Une information absente ou illisible vaut null. Ne calcule pas une valeur qui n'est pas écrite.
- Ne retiens que les ACTIONS cotées à la BRVM. Mets dans lignes_ignorees (texte court) les obligations, OPCVM/FCP, espèces/liquidités, dividendes, droits, frais de tenue de compte, totaux et sous-totaux.
- Relevé de portefeuille : une ligne par titre, nature « position », quantite = nombre d'actions détenues, prix_unitaire = prix de revient unitaire (PRU, coût moyen d'acquisition) s'il est écrit, sinon null (ne mets JAMAIS le cours du jour à la place), montant = coût total d'acquisition s'il est écrit, date = null.
- Historique ou avis d'opéré : une ligne par opération, nature « achat » ou « vente », date de l'opération (date d'exécution ou de négociation), quantite, prix_unitaire = cours d'exécution, frais = total des commissions, frais et taxes de la ligne si indiqué, montant = montant net de l'opération si indiqué.
- symbole : code de la valeur s'il figure (ex. SNTS, ORAC, SGBC, ETIT), sinon null. libelle : nom de la valeur tel qu'écrit.
- Nombres sans séparateur de milliers (1 234 567,50 devient 1234567.5). Dates au format AAAA-MM-JJ (attention : les dates du document sont au format jour/mois/année).
- date_document : date du relevé (« arrêté au », « situation au ») au format AAAA-MM-JJ.
- type_document « autre » si le document n'est pas un relevé ou un avis d'opéré de SGI.`;

export interface SecurityRef {
  id: string;
  symbol: string;
  name: string;
}

export interface ExistingTrade {
  securityId: string;
  side: "achat" | "vente";
  date: string;
  quantity: number;
  unitPrice: number;
}

export interface ReviewLine {
  key: string;
  include: boolean;
  /** Valeur telle qu'écrite sur le document */
  label: string;
  securityId: string | null;
  side: "achat" | "vente";
  /** Position du relevé, reprise comme un achat au prix de revient */
  fromPosition: boolean;
  date: string;
  quantity: number | null;
  unitPrice: number | null;
  fees: number;
  warnings: string[];
}

const isoDate = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) ? d : null);
const positive = (n: number | null | undefined) => (n != null && Number.isFinite(n) && n > 0 ? n : null);
const round2 = (n: number) => Math.round(n * 100) / 100;

export function matchSecurity(symbol: string | null, label: string, securities: SecurityRef[]): SecurityRef | null {
  const sym = symbol?.trim().toUpperCase().replace(/\s+/g, "");
  if (sym) {
    const bySymbol = securities.find((s) => s.symbol.toUpperCase() === sym);
    if (bySymbol) return bySymbol;
  }
  const refs: CompanyRef[] = securities.map((s) => ({ id: s.id, name: s.name, symbols: [s.symbol] }));
  const byName = matchCompany(label, refs) ?? (sym ? matchCompany(sym, refs) : null);
  return byName ? (securities.find((s) => s.id === byName.id) ?? null) : null;
}

/**
 * Lignes à relire par l'utilisateur : société reconnue, opération, date, quantité, prix et frais,
 * avec les points à vérifier. Une ligne incomplète, non reconnue ou déjà présente dans le
 * portefeuille est décochée par défaut.
 */
export function buildReviewLines(statement: Statement, securities: SecurityRef[], existing: ExistingTrade[], today: string): ReviewLine[] {
  const docDate = isoDate(statement.date_document);
  return statement.lignes.slice(0, 300).map((l, i) => {
    const warnings: string[] = [];
    const security = matchSecurity(l.symbole, l.libelle, securities);
    if (!security) warnings.push("Société non reconnue : choisissez-la dans la liste.");
    const fromPosition = l.nature === "position";
    const side = l.nature === "vente" ? "vente" : "achat";

    let date = isoDate(l.date) ?? docDate;
    if (!date) {
      date = today;
      warnings.push(fromPosition ? "Date du relevé absente : date du jour proposée, à corriger si besoin." : "Date de l'opération absente : à compléter.");
    }
    if (date > today) {
      warnings.push("Date dans le futur : à corriger.");
      date = today;
    }

    let quantity = positive(l.quantite);
    if (quantity !== null && !Number.isInteger(quantity)) {
      warnings.push("Quantité non entière : à vérifier.");
      quantity = Math.round(quantity);
    }
    if (quantity === null) warnings.push("Quantité absente : à compléter.");

    let unitPrice = positive(l.prix_unitaire);
    const amount = positive(l.montant);
    const fees = positive(l.frais) ?? 0;
    if (unitPrice === null && amount !== null && quantity) {
      // Coût total d'une position (frais compris) ou montant net d'une opération
      unitPrice = round2(fromPosition ? amount / quantity : side === "achat" ? (amount - fees) / quantity : (amount + fees) / quantity);
      if (!(unitPrice > 0)) unitPrice = null;
    }
    if (unitPrice === null) warnings.push(fromPosition ? "Prix de revient absent du relevé : indiquez votre prix moyen d'achat." : "Prix absent : à compléter.");
    else unitPrice = round2(unitPrice);

    const duplicate =
      security !== null &&
      quantity !== null &&
      unitPrice !== null &&
      existing.some((t) => t.securityId === security.id && t.side === side && t.date === date && t.quantity === quantity && Math.abs(t.unitPrice - unitPrice!) <= unitPrice! * 0.005);
    if (duplicate) warnings.push("Déjà présente dans votre portefeuille.");
    const alreadyHeld = fromPosition && security !== null && existing.some((t) => t.securityId === security.id);
    if (alreadyHeld) warnings.push("Ce titre figure déjà dans ce portefeuille : reprendre la position l'ajouterait une seconde fois.");

    return {
      key: `l${i}`,
      include: security !== null && quantity !== null && unitPrice !== null && !duplicate && !alreadyHeld,
      label: (l.symbole && !l.libelle.toUpperCase().includes(l.symbole.toUpperCase()) ? `${l.symbole} — ${l.libelle}` : l.libelle || l.symbole || "").slice(0, 160),
      securityId: security?.id ?? null,
      side,
      fromPosition,
      date,
      quantity,
      unitPrice,
      fees: fromPosition ? 0 : round2(fees),
      warnings,
    };
  });
}
