/**
 * Référentiel tiré du BOC : secteurs officiels BRVM et pays d'après le symbole.
 * Convention BRVM : la dernière lettre du symbole indique le pays (BF pour le Burkina Faso).
 */
export const BOC_SECTORS: Record<string, string> = {
  TEL: "Télécommunications",
  FIN: "Services financiers",
  CD: "Consommation discrétionnaire",
  CB: "Consommation de base",
  IND: "Industriels",
  ENE: "Énergie",
  SPU: "Services publics",
};

const COUNTRY_BY_SUFFIX: Record<string, string> = {
  C: "Côte d'Ivoire",
  S: "Sénégal",
  B: "Bénin",
  M: "Mali",
  N: "Niger",
  T: "Togo",
};

export function countryFromSymbol(symbol: string): string | null {
  if (symbol.endsWith("BF")) return "Burkina Faso";
  return COUNTRY_BY_SUFFIX[symbol.slice(-1)] ?? null;
}

export function sectorFromCode(code: string | null): string | null {
  return code ? (BOC_SECTORS[code] ?? null) : null;
}

const SMALL_WORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "d", "l"]);
const KEEP_UPPER = new Set(["CI", "SN", "BF", "BN", "ML", "NG", "TG", "SA", "BICI", "BIIC", "CIE", "SODE", "NEI", "CEDA", "SMB", "SAPH", "SOGB", "SITAB", "SAFCA", "SETAO", "SIEM", "TR"]);

/** « SOCIETE IVOIRIENNE DE BANQUE » → « Societe Ivoirienne de Banque » (sigles conservés). */
export function displayNameFromBoc(raw: string): string {
  return raw
    .split(/\s+/)
    .map((word, i) => {
      const bare = word.replace(/[^A-Za-zÀ-ÿ'-]/g, "");
      if (KEEP_UPPER.has(bare.toUpperCase()) || /\./.test(word)) return word;
      const lower = word.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower.replace(/'.*/, ""))) return lower;
      return lower.replace(/(^|[-'(])([a-zà-ÿ])/g, (_, p, c) => p + c.toUpperCase());
    })
    .join(" ");
}

export function slugify(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
