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

export function matchBroker<T extends BrokerRef>(input: string | null | undefined, brokers: T[]): T | null {
  if (!input) return null;
  const q = normalizeBroker(input);
  if (q.length < 2) return null;
  const qBase = q.replace(/\([^)]*\)/g, " ").replace(/\b(sa|s a)\b/g, " ").replace(/\s+/g, " ").trim();
  const qAcr = brokerAcronym(input);
  const exact = brokers.find((b) => normalizeBroker(b.name) === q || baseName(b.name) === qBase);
  if (exact) return exact;
  const byAcronym = brokers.find((b) => {
    const a = brokerAcronym(b.name);
    return a !== null && (a === q || a === qBase || (qAcr !== null && a === qAcr));
  });
  if (byAcronym) return byAcronym;
  // « SGI Bénin » / « Hudson » : début du nom, s'il ne désigne qu'une seule SGI
  if (qBase.length >= 4) {
    const prefix = brokers.filter((b) => baseName(b.name).startsWith(qBase) || qBase.startsWith(baseName(b.name)));
    if (prefix.length === 1) return prefix[0];
  }
  return null;
}
