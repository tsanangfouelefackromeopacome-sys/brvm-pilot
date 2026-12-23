import "server-only";
import { isIP } from "node:net";

/**
 * Téléchargement d'un flux déclaré par l'administration.
 * Garde-fous : https uniquement, hôtes internes refusés, 3 redirections au plus
 * (chacune revérifiée), délai de 10 s et taille limitée à 2 Mo.
 */

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export class FeedFetchError extends Error {
  /** Code HTTP renvoyé par le site du flux, quand il a répondu. */
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

function isPrivateIPv4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Refuse les cibles manifestement internes (protection SSRF de premier niveau). */
export function assertPublicHttpsUrl(value: string): URL {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new FeedFetchError("Adresse du flux invalide.");
  }
  if (u.protocol !== "https:") throw new FeedFetchError("Seuls les flux en https sont acceptés.");
  if (u.username || u.password) throw new FeedFetchError("L'adresse du flux ne doit pas contenir d'identifiants.");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) {
    throw new FeedFetchError("Hôte non autorisé.");
  }
  const v = isIP(host);
  if (v === 4 && isPrivateIPv4(host)) throw new FeedFetchError("Hôte non autorisé.");
  if (v === 6) throw new FeedFetchError("Utilisez un nom de domaine plutôt qu'une adresse IP.");
  return u;
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new FeedFetchError("Flux trop volumineux (2 Mo maximum).");
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

export async function fetchFeed(url: string): Promise<string> {
  let target = assertPublicHttpsUrl(url);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    let res: Response;
    try {
      res = await fetch(target, {
        redirect: "manual",
        signal,
        headers: { accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8", "user-agent": "BRVM-PILOT-Actualites/1.0" },
        cache: "no-store",
      });
    } catch (e) {
      throw new FeedFetchError(e instanceof Error && e.name === "TimeoutError" ? "Le flux n'a pas répondu à temps." : "Flux injoignable.");
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new FeedFetchError("Redirection invalide.");
      target = assertPublicHttpsUrl(new URL(loc, target).toString());
      continue;
    }
    if (!res.ok) throw new FeedFetchError(`Le flux a répondu avec le code ${res.status}.`, res.status);
    return readLimited(res);
  }
  throw new FeedFetchError("Trop de redirections.");
}
