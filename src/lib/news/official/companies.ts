import { simplify } from "./text";

/**
 * Rattachement d'un nom de société (tel qu'écrit sur brvm.org) à une société de la base.
 * 1. Table d'alias connue (noms courts utilisés par la BRVM → symbole boursier).
 * 2. Sinon, comparaison des mots significatifs du nom.
 */

export interface CompanyRef {
  id: string;
  name: string;
  symbols: string[];
}

/** Noms utilisés dans les annonces de brvm.org → symbole de l'action. */
const ALIASES: Record<string, string> = {
  sonatel: "SNTS",
  "bici ci": "BICC",
  bicici: "BICC",
  "banque internationale pour le commerce et l industrie de cote d ivoire": "BICC",
  "safca ci": "SAFC",
  sgci: "SGBC",
  "societe generale cote d ivoire": "SGBC",
  "bernabe ci": "BNBC",
  bernabe: "BNBC",
  "cfao motors ci": "CFAC",
  "compagnie francaise de l afrique occidentale en cote d ivoire cfao ci": "CFAC",
  "tractafric ci": "PRSC",
  "tractafric motors ci": "PRSC",
  total: "TTLC",
  "total ci": "TTLC",
  "totalenergies marketing cote d ivoire": "TTLC",
  "bollore transport logistics": "SDSC",
  "africa global logistics agl cote d ivoire": "SDSC",
  sitab: "STBC",
  "nestle ci": "NTLC",
  "uniwax ci": "UNXC",
  "setao ci": "STAC",
  sodeci: "SDCC",
  "cie ci": "CIEC",
  "filtisac ci": "FTSC",
  sicor: "SICC",
  sicable: "CABC",
  smb: "SMBC",
  sogb: "SOGC",
  "saph ci": "SPHC",
  "crown siem ci": "SEMC",
  "air liquide ci": "SIVC",
  solibra: "SLBC",
  "palm ci": "PALC",
  "servair abidjan ci": "ABJC",
  "nei ceda ci": "NEIC",
  "bank of africa bn": "BOAB",
  "bank of africa ng": "BOAN",
  "bank of africa bf": "BOABF",
  "bank of africa ml": "BOAM",
  "bank of africa sn": "BOAS",
  "bank of africa ci": "BOAC",
  "onatel bf": "ONTBF",
  "ecobank tg": "ETIT",
  "ecobank transnational incorporated": "ETIT",
  oragroup: "ORGT",
  "oragroup tg": "ORGT",
  "total senegal s a": "TTLS",
  "total senegal": "TTLS",
  "vivo energy ci": "SHEC",
  "unilever ci": "UNLC",
  sib: "SIBC",
  sucrivoire: "SCRC",
  "ecobank ci": "ECOC",
  nsbc: "NSBC",
  "nsia banque ci": "NSBC",
  "orange ci": "ORAC",
  "orange cote d ivoire": "ORAC",
  "coris bank international": "CBIBF",
  "coris bank international bf": "CBIBF",
  "bridge bank group ci": "BBGC",
  "loterie nationale du benin": "LNBB",
  "lnb bn": "LNBB",
  "biic bn": "BICB",
  lnb: "LNBB",
  nei: "NEIC",
  cfao: "CFAC",
  "cfao ci": "CFAC",
  "societe ivoirienne d emballage metallique crown siem": "SEMC",
  "moov africa burkina faso": "ONTBF",
  "erium cote d ivoire": "SIVC",
};

/** Mots trop fréquents pour distinguer deux sociétés. */
const STOP = new Set(["ci", "cote", "d", "ivoire", "de", "du", "des", "la", "le", "l", "et", "en", "sa", "s", "a", "group", "groupe", "bn", "bf", "sn", "ml", "ng", "tg", "of", "and", "the"]);

function words(s: string) {
  return simplify(s)
    .split(" ")
    .filter((w) => w.length > 0 && !STOP.has(w));
}

function idfTable(companies: CompanyRef[]) {
  const df = new Map<string, number>();
  for (const c of companies) for (const w of new Set(words(c.name))) df.set(w, (df.get(w) ?? 0) + 1);
  const n = companies.length;
  return (w: string) => Math.log(1 + n / Math.max(0.5, df.get(w) ?? 0));
}

function matchOne(name: string, companies: CompanyRef[], idf: (w: string) => number): CompanyRef | null {
  const key = simplify(name);
  if (key.length < 2) return null;
  const alias = ALIASES[key];
  if (alias) {
    const hit = companies.find((c) => c.symbols.includes(alias));
    if (hit) return hit;
  }
  const exact = companies.find((c) => simplify(c.name) === key || c.symbols.includes(key.toUpperCase()));
  if (exact) return exact;

  const target = [...new Set(words(name))];
  if (target.length === 0) return null;
  const targetWeight = target.reduce((s, w) => s + idf(w), 0);
  let best: CompanyRef | null = null;
  let bestScore = 0;
  let secondScore = 0;
  const covering: CompanyRef[] = [];
  for (const c of companies) {
    const w = [...new Set(words(c.name))];
    if (w.length === 0) continue;
    const common = target.filter((x) => w.includes(x));
    const commonWeight = common.reduce((s, x) => s + idf(x), 0);
    // Tous les mots du nom cherché sont présents, dont au moins un propre à cette seule société
    if (common.length === target.length && common.some((x) => idf(x) >= Math.log(1 + companies.length) - 1e-9)) covering.push(c);
    const score = commonWeight / Math.max(targetWeight, w.reduce((s, x) => s + idf(x), 0));
    if (score > bestScore) {
      secondScore = bestScore;
      best = c;
      bestScore = score;
    } else if (score > secondScore) secondScore = score;
  }
  // Un rattachement n'est retenu que s'il se détache nettement du deuxième candidat
  if (bestScore >= 0.6 && secondScore < bestScore * 0.85) return best;
  return covering.length === 1 ? covering[0] : null;
}

/** Symbole d'un nom présent dans la table d'alias (correspondance exacte uniquement, sans rapprochement). */
export function aliasSymbol(name: string): string | null {
  return ALIASES[simplify(name.replace(/\([^()]*\)/g, " "))] ?? null;
}

export function matchCompany(name: string | null | undefined, companies: CompanyRef[]): CompanyRef | null {
  if (!name || companies.length === 0) return null;
  const idf = idfTable(companies);
  // Le sigle entre parenthèses est souvent le plus fiable : « Société … du Sénégal (SONATEL) »
  for (const [, inner] of name.matchAll(/\(([^()]{2,40})\)/g)) {
    const hit = matchOne(inner, companies, idf);
    if (hit) return hit;
  }
  return matchOne(name, companies, idf);
}
