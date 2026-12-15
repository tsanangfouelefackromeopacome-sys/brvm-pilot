/**
 * Origine des chiffres d'une séance : Bulletin Officiel de la Cote (PDF) ou, en attendant sa
 * publication, cours provisoires lus sur les pages « Journée de cotation » de brvm.org.
 */
export const PROVISIONAL_SOURCE_URL = "https://www.brvm.org/fr/cours-actions/0";

export function isProvisionalSource(sourceUrl: string | null | undefined) {
  return sourceUrl === PROVISIONAL_SOURCE_URL;
}

/** Fin de phrase « … cours de clôture {closingSource} » selon l'origine des chiffres. */
export function closingSource(provisional: boolean) {
  return provisional ? "affiché sur brvm.org (cours provisoire, en attendant le Bulletin Officiel de la Cote)" : "publié dans le Bulletin Officiel de la Cote";
}
