/**
 * Bouton « Retour » : page de repli quand il n'y a pas de page précédente dans
 * l'application (lien ouvert directement, partagé ou depuis un moteur de recherche).
 */

/** Chemins intermédiaires sans page propre : on remonte d'un niveau de plus. */
const NO_PAGE = [/^\/academie\/[^/]+\/quiz$/, /^\/inspiration\/citations$/, /^\/partage(\/[^/]+)?$/];

/** Page parente d'un chemin, ou la page d'accueil de l'espace pour une rubrique principale. */
export function parentPath(pathname: string, home: string): string {
  let parts = pathname.split("/").filter(Boolean);
  while (parts.length > 1) {
    parts = parts.slice(0, -1);
    const candidate = `/${parts.join("/")}`;
    if (!NO_PAGE.some((re) => re.test(candidate))) return candidate;
  }
  return home;
}
