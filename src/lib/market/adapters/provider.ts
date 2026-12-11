import type { IngestedDailyQuote } from "../types";

export interface MarketDataProvider {
  readonly code: "demo_marche" | "brvm_officiel";
  readonly label: string;
  readonly isDemo: boolean;
  isConfigured(): boolean;
  /** Cotations de la dernière séance disponible. */
  fetchLatestSession(): Promise<IngestedDailyQuote[]>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}
