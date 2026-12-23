/**
 * Reconnaissance d'une SGI à partir de ce que l'utilisateur écrit (« FGI », « Finance Gestion et
 * Intermédiation », « sgi bénin »…) dans la liste officielle des SGI agréées (AMF-UMOA).
 */

export interface BrokerRef {
  id: string;
  name: string;
}

export function normalizeBroker(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, " ")
    .replace(/[^a-z0-9()&]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sigle entre parenthèses (« FINANCE GESTION ET INTERMÉDIATION (FGI) » → « fgi »), s'il y en a un. */
export function brokerAcronym(name: string): string | null {
  const m = normalizeBroker(name).match(/\(([a-z0-9& ]{2,20})\)/);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
}

/** Nom sans le sigle ni la mention « ex … » entre parenthèses. */
function baseName(name: string) {
  return normalizeBroker(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(sa|s a)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nom court pour l'affichage : le sigle s'il existe, sinon le nom. */
export function brokerShortName(name: string) {
  const m = name.match(/\(([^)]{2,20})\)/);
  return m && !/^ex\s/i.test(m[1]) ? m[1].trim() : name.replace(/\s*\([^)]*\)/g, "").trim();
}

/** Sans le mot « SGI » en tête (« SGI NSIA CAPITAL » s'écrit souvent « NSIA Capital »). */
const withoutSgi = (s: string) => s.replace(/^sgi\s+/, "");

/** Noms d'usage, anciens noms et sigles absents de la liste officielle → début du nom officiel. */
const ALIASES: Record<string, string> = {
  uca: "united capital for africa",
  "edc investment corporation": "ecobank investment corporation",
  "images finances internationales": "image finances internationales",
  "africaine de bourse": "attijari securities west africa",
  "matha capital": "matha securities",
  "sgi nsia finances": "sgi nsia capital",
  "nsia finances": "sgi nsia capital",
};

/** Mots trop courants pour désigner une SGI à eux seuls. */
const GENERIC = new Set(["sgi", "societe", "africa", "african", "africaine", "capital", "finance", "finances", "bourse", "global", "united", "compagnie", "securities"]);

export function matchBroker<T extends BrokerRef>(input: string | null | undefined, brokers: T[]): T | null {
  if (!input) return null;
  const q = normalizeBroker(input);
  if (q.length < 2) return null;
  const qBase = q.replace(/\([^)]*\)/g, " ").replace(/\b(sa|s a)\b/g, " ").replace(/\s+/g, " ").trim();
  const qAcr = brokerAcronym(input);
  const exact = brokers.find((b) => normalizeBroker(b.name) === q || baseName(b.name) === qBase || withoutSgi(baseName(b.name)) === withoutSgi(qBase));
  if (exact) return exact;
  const alias = ALIASES[qBase];
  if (alias) {
    const target = brokers.find((b) => baseName(b.name).startsWith(alias));
    if (target) return target;
  }
  // Sigle : « CGF » pour « (CGF BOURSE) », « OAM » pour « (OAM CI) »
  const byAcronym = brokers.find((b) => {
    const a = brokerAcronym(b.name);
    const short = withoutSgi(qBase);
    return a !== null && !a.startsWith("ex ") && (a === q || a === qBase || a === short || (qAcr !== null && a === qAcr) || (short.length >= 3 && a.split(" ")[0] === short));
  });
  if (byAcronym) return byAcronym;
  // « SGI Bénin » / « Hudson » : début du nom, s'il ne désigne qu'une seule SGI
  const qShort = withoutSgi(qBase);
  if (qShort.length >= 4) {
    const prefix = brokers.filter((b) => {
      const name = withoutSgi(baseName(b.name));
      return name.startsWith(qShort) || qShort.startsWith(name);
    });
    if (prefix.length === 1) return prefix[0];
  }
  // Premier mot distinctif : « GEK » pour « GEK CAPITAL », « Matha … » pour « MATHA SECURITIES »
  const first = qShort.split(" ")[0];
  if (first.length >= 3 && !GENERIC.has(first)) {
    const byWord = brokers.filter((b) => withoutSgi(baseName(b.name)).split(" ")[0] === first);
    if (byWord.length === 1) return byWord[0];
  }
  return null;
}
