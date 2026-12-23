import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AiProviderError, type AiProvider, type AiRequest, type AiResult } from "./types";

/**
 * Modèles qui acceptent le repli automatique côté serveur (`fallbacks`).
 * Claude Haiku 5.5 ne l'accepte pas : un refus y est géré par l'application (message affiché).
 */
export function supportsServerFallback(model: string) {
  return /^claude-(opus-5|sonnet-5-[56]|fable-|mythos-)/.test(model);
}

/**
 * Implémentation Anthropic (Claude) du fournisseur d'IA.
 * - Clé API lue côté serveur uniquement (jamais exposée au navigateur).
 * - Réflexion adaptative + effort explicite (« low » pour les réponses rapides et économiques).
 * - Repli serveur automatique (server-side fallback) seulement sur les modèles qui le proposent.
 * - stop_reason « refusal » géré explicitement.
 */
export class AnthropicProvider implements AiProvider {
  readonly id = "anthropic";
  private client: Anthropic;

  constructor(
    apiKey: string,
    readonly model: string,
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
  }

  private params(req: AiRequest) {
    const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: "text", text: req.system }];
    if (req.context) system.push({ type: "text", text: req.context });
    return {
      model: this.model,
      max_tokens: req.maxTokens,
      // Partie stable en premier : le cache automatique couvre le préfixe de la conversation
      cache_control: { type: "ephemeral" as const },
      system,
      thinking: { type: "adaptive" as const },
      output_config: { effort: req.effort ?? "medium" },
      ...(supportsServerFallback(this.model)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    };
  }

  private toResult(message: Anthropic.Beta.BetaMessage, streamedText?: string): AiResult {
    const text =
      streamedText ??
      message.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
    return {
      text,
      provider: this.id,
      model: message.model,
      inputTokens:
        message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0),
      outputTokens: message.usage.output_tokens,
      refused: message.stop_reason === "refusal",
      truncated: message.stop_reason === "max_tokens",
    };
  }

  private translate(error: unknown): never {
    if (error instanceof AiProviderError) throw error;
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new AiProviderError("L'assistant n'est pas correctement configuré (clé API refusée).", "configuration");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new AiProviderError("L'assistant est très sollicité. Réessayez dans un instant.", "saturation");
    }
    if (error instanceof Anthropic.BadRequestError) {
      throw new AiProviderError("La demande n'a pas pu être traitée. Reformulez votre question.", "requete");
    }
    if (error instanceof Anthropic.APIError) {
      throw new AiProviderError("Le service d'IA est momentanément indisponible.", "indisponible");
    }
    throw error;
  }

  async stream(req: AiRequest, onText: (delta: string) => void): Promise<AiResult> {
    try {
      const stream = this.client.beta.messages.stream(this.params(req), { signal: req.signal });
      let text = "";
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          text += event.delta.text;
          onText(event.delta.text);
        }
      }
      const final = await stream.finalMessage();
      return this.toResult(final, text);
    } catch (error) {
      this.translate(error);
    }
  }

  async complete(req: AiRequest): Promise<AiResult> {
    try {
      const final = await this.client.beta.messages.stream(this.params(req), { signal: req.signal }).finalMessage();
      return this.toResult(final);
    } catch (error) {
      this.translate(error);
    }
  }
}
