import "server-only";
import { z } from "zod";
import type { IngestedDailyQuote } from "../types";
import { ProviderNotConfiguredError, type MarketDataProvider } from "./provider";

/**
 * Adaptateur pour un flux de cotations OFFICIEL ou LICENCIÉ.
 *
 * ⚠️ Aucune API publique officielle n'est supposée ici. Cet adaptateur ne
 * s'active qu'avec une URL et une clé fournies par un fournisseur avec lequel
 * BRVM PILOT a conclu un accord de diffusion. Le format attendu ci-dessous est
 * un contrat NORMALISÉ : si le fournisseur utilise un autre format, adaptez
 * uniquement la fonction `mapPayload` (voir docs/INTEGRATIONS.md).
 *
 * Contrat attendu (GET {BRVM_DATA_API_URL}, en-tête Authorization: Bearer {clé}) :
 * {
 *   "date": "AAAA-MM-JJ",
 *   "quotes": [{ "symbol": "SNTS", "open": 0, "high": 0, "low": 0, "close": 0, "volume": 0, "value": 0 }]
 * }
 */
const payloadSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quotes: z
    .array(
      z.object({
        symbol: z.string().regex(/^[A-Z0-9]{2,12}$/),
        open: z.number().positive().nullable().optional(),
        high: z.number().positive().nullable().optional(),
        low: z.number().positive().nullable().optional(),
        close: z.number().positive(),
        volume: z.number().int().nonnegative().nullable().optional(),
        value: z.number().nonnegative().nullable().optional(),
      }),
    )
    .max(500),
});

export class LicensedBrvmProvider implements MarketDataProvider {
  readonly code = "brvm_officiel" as const;
  readonly label = "Flux officiel BRVM / fournisseur licencié";
  readonly isDemo = false;

  constructor(
    private readonly url?: string,
    private readonly apiKey?: string,
  ) {}

  isConfigured() {
    return Boolean(this.url && this.apiKey && this.url.startsWith("https://"));
  }

  async fetchLatestSession(): Promise<IngestedDailyQuote[]> {
    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "Flux de marché non configuré : renseignez BRVM_DATA_API_URL (https) et BRVM_DATA_API_KEY après accord avec un fournisseur licencié.",
      );
    }
    const res = await fetch(this.url!, {
      headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Le fournisseur a répondu ${res.status}.`);
    return this.mapPayload(await res.json());
  }

  /** Point d'adaptation au format réel du fournisseur. */
  mapPayload(raw: unknown): IngestedDailyQuote[] {
    const parsed = payloadSchema.parse(raw);
    return parsed.quotes.map((q) => ({
      symbol: q.symbol,
      date: parsed.date,
      open: q.open ?? null,
      high: q.high ?? null,
      low: q.low ?? null,
      close: q.close,
      volume: q.volume ?? 0,
      tradedValue: q.value ?? 0,
    }));
  }
}
