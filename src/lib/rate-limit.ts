import "server-only";

/**
 * Limitation de débit en mémoire (fenêtre glissante simple).
 * Suffisant pour une instance unique ; en production multi-instances,
 * remplacer par un stockage partagé (Redis/Upstash) — voir docs/SECURITE.md.
 * Supabase Auth applique en plus ses propres limites (config.jsonc > auth.rate_limit).
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfterSec: 0 };
}

/** Efface un compteur (ex. après une connexion réussie : seuls les échecs comptent). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/** Identifiant client approximatif (IP transmise par le proxy de la plateforme). */
export async function clientKey(prefix: string): Promise<string> {
  const { headers } = await import("next/headers");
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  return `${prefix}:${ip}`;
}
