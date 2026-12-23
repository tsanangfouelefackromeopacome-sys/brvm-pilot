import "server-only";
import { serverEnv } from "@/lib/env";
import { AnthropicProvider } from "./anthropic";
import type { AiProvider } from "./types";

let cached: AiProvider | null | undefined;

/** Fournisseur d'IA configuré, ou null si aucun (l'interface affiche alors « non configuré »). */
export function getAiProvider(): AiProvider | null {
  if (cached !== undefined) return cached;
  const env = serverEnv();
  cached = env.AI_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY ? new AnthropicProvider(env.ANTHROPIC_API_KEY, env.AI_MODEL) : null;
  return cached;
}

/** Questions par jour selon le niveau d'accès (variables d'environnement, ajustables sans redéployer le code). */
export function aiDailyLimit(tier: "gratuit" | "essentiel" | "premium") {
  const env = serverEnv();
  if (tier === "premium") return env.AI_DAILY_LIMIT_PREMIUM;
  if (tier === "essentiel") return env.AI_DAILY_LIMIT_ESSENTIEL;
  return env.AI_DAILY_LIMIT_FREE;
}
