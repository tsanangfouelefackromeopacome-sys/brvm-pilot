/**
 * Nettoie un message d'erreur technique avant de le stocker ou de l'afficher
 * dans l'administration : retire les paramètres d'URL (qui peuvent porter des
 * jetons), masque les secrets explicites et limite la longueur.
 */
export function redactErrorMessage(message: string, maxLength = 300): string {
  const cleaned = message
    // Paramètres de requête et fragments d'URL
    .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/gi, "$1")
    // Identifiants intégrés dans une URL (https://user:pass@hote)
    .replace(/(https?:\/\/)[^\s/@"']+@/gi, "$1")
    // Paires clé=valeur ou clé: valeur sensibles
    .replace(/\b(api[_-]?key|apikey|token|access[_-]?token|secret|password|passwd|authorization|bearer)\b(\s*[:=]\s*|\s+)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1$2[masqué]")
    // Jetons ressemblant à des clés (longues suites sans espace)
    .replace(/\b(sk|pk|rk|sb)[-_][A-Za-z0-9_-]{16,}\b/g, "[masqué]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}
