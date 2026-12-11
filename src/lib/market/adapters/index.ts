import "server-only";
import { serverEnv } from "@/lib/env";
import type { IngestedDailyQuote } from "../types";
import { LicensedBrvmProvider } from "./licensed-brvm";
import type { MarketDataProvider } from "./provider";

export { ProviderNotConfiguredError, type MarketDataProvider } from "./provider";

/**
 * Architecture d'intégration des données de marché
 * ------------------------------------------------
 * L'application LIT toujours les cours depuis la base (tables market_prices,
 * market_index_values), avec l'indicateur is_demo et la source (data_sources).
 *
 * Un « fournisseur » (MarketDataProvider) ALIMENTE la base lors d'une
 * synchronisation (tâche planifiée /api/cron/sync-marche) :
 *   - demo           : aucune ingestion ; les cours fictifs sont chargés par le seed local.
 *   - brvm_officiel  : flux officiel ou licencié (voir licensed-brvm.ts). Nécessite un
 *                      accord de diffusion et des identifiants (BRVM_DATA_API_URL / _KEY).
 */
class DemoProvider implements MarketDataProvider {
  readonly code = "demo_marche" as const;
  readonly label = "Données de démonstration (cours fictifs)";
  readonly isDemo = true;
  isConfigured() {
    return true;
  }
  async fetchLatestSession(): Promise<IngestedDailyQuote[]> {
    // Volontairement vide : aucune cotation n'est fabriquée à la volée.
    return [];
  }
}

export function getMarketDataProvider(): MarketDataProvider {
  const env = serverEnv();
  if (env.MARKET_DATA_PROVIDER === "brvm_officiel") {
    return new LicensedBrvmProvider(env.BRVM_DATA_API_URL, env.BRVM_DATA_API_KEY);
  }
  return new DemoProvider();
}
