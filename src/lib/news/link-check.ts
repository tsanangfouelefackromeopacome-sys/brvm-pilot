/**
 * Contrôle des liens des sites des acteurs agréés : traduction d'une réponse HTTP ou d'une
 * erreur réseau en état lisible par l'administrateur. Un site qui répond mais filtre les
 * robots (401, 403, 429) n'est pas en panne pour un visiteur : il est compté comme en ligne.
 */

export type LinkCheck = { status: "ok" | "erreur"; note: string | null };

export const LINK_CHECK_TIMEOUT_MS = 10_000;

export function classifyHttpStatus(code: number): LinkCheck {
  if (code >= 200 && code < 400) return { status: "ok", note: null };
  if (code === 401 || code === 403 || code === 429) {
    return { status: "ok", note: `Le site répond mais limite les vérifications automatiques (code ${code}).` };
  }
  if (code === 404 || code === 410) return { status: "erreur", note: `Page introuvable (code ${code}).` };
  if (code >= 500) return { status: "erreur", note: `Le site renvoie une erreur (code ${code}).` };
  return { status: "erreur", note: `Le site refuse la page (code ${code}).` };
}

/** Erreur réseau de fetch (undici) : la cause porte le code système. */
export function classifyFetchError(error: unknown): LinkCheck {
  const e = error as { name?: string; code?: string; cause?: { code?: string; name?: string } } | null;
  const name = e?.name ?? "";
  const code = `${e?.cause?.code ?? e?.code ?? ""}`;
  if (name === "TimeoutError" || name === "AbortError" || /TIMEOUT/i.test(code)) {
    return { status: "erreur", note: `Le site ne répond pas (délai de ${LINK_CHECK_TIMEOUT_MS / 1000} s dépassé).` };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return { status: "erreur", note: "Adresse introuvable (nom de domaine inconnu)." };
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS|ERR_SSL/i.test(code)) return { status: "erreur", note: "Certificat de sécurité refusé." };
  if (code === "ECONNREFUSED") return { status: "erreur", note: "Connexion refusée par le serveur du site." };
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET") return { status: "erreur", note: "Connexion interrompue par le serveur du site." };
  return { status: "erreur", note: "Le site est injoignable." };
}
