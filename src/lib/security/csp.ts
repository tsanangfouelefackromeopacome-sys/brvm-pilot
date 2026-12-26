import { OFFICIAL_SITE_URL } from "@/lib/site";

/**
 * Politique de sécurité du contenu (CSP) avec nonce par requête.
 *
 * - Scripts : uniquement ceux portant le nonce de la requête ('strict-dynamic'
 *   autorise les scripts qu'ils chargent eux-mêmes). Aucun script tiers.
 * - Styles : 'unsafe-inline' reste nécessaire pour les attributs style générés
 *   par React (barres de progression, graphiques) et les toasts.
 * - Cadres : uniquement les lecteurs vidéo YouTube (nocookie) et Vimeo (Académie, vidéothèque).
 * - Images : en plus du site et de Supabase, les miniatures des vidéos YouTube (i.ytimg.com) et les images
 *   des e-mails, toujours servies par le site officiel (aperçu des réponses, y compris hors production).
 * - Le site ne peut pas être intégré dans une page tierce (frame-ancestors 'none').
 */
export interface CspOptions {
  dev: boolean;
  supabaseUrl?: string;
  /** Ajoute upgrade-insecure-requests (uniquement quand le site est servi en HTTPS). */
  https?: boolean;
}

export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function supabaseOrigins(url: string | undefined): string[] {
  if (!url) return [];
  try {
    const u = new URL(url);
    const ws = `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
    return [u.origin, ws];
  } catch {
    return [];
  }
}

export function buildCsp(nonce: string, { dev, supabaseUrl, https = !dev }: CspOptions): string {
  const supabase = supabaseOrigins(supabaseUrl);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-eval' uniquement en développement (outils de débogage de React/Next).
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", "https://i.ytimg.com", OFFICIAL_SITE_URL, ...supabase.slice(0, 1)],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...supabase, ...(dev ? ["ws:"] : [])],
    "frame-src": ["https://www.youtube-nocookie.com", "https://player.vimeo.com"],
    "media-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (https) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}
