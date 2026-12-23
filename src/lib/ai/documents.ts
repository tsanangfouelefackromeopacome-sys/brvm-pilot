import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { serverEnv } from "@/lib/env";

/**
 * Lecture de documents par l'IA (Claude) : avis officiels scannés, fiches de tarification,
 * relevés de portefeuille… Le document est envoyé tel quel (PDF ou image) et la réponse est
 * contrainte par un schéma (sorties structurées), puis validée par zod.
 *  - La clé API reste côté serveur.
 *  - Effort « low » : extraction rapide et économique.
 *  - Un refus du modèle ou une réponse incomplète est signalé, jamais remplacé par une valeur inventée.
 */

export type DocumentMediaType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | "image/gif";

export interface DocumentInput {
  /** Contenu en base64 */
  data: string;
  mediaType: DocumentMediaType;
}

export class DocumentReadError extends Error {
  constructor(
    message: string,
    readonly code: "non_configure" | "refus" | "illisible" | "service",
  ) {
    super(message);
  }
}

let client: Anthropic | null | undefined;

function getClient() {
  if (client !== undefined) return client;
  const env = serverEnv();
  client = env.AI_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 50_000 }) : null;
  return client;
}

/** L'IA est-elle configurée sur ce serveur ? */
export function documentReaderAvailable() {
  return getClient() !== null;
}

function block(doc: DocumentInput): Anthropic.ContentBlockParam {
  return doc.mediaType === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: doc.data } }
    : { type: "image", source: { type: "base64", media_type: doc.mediaType, data: doc.data } };
}

/**
 * Extrait des données structurées d'un ou plusieurs documents (ou d'un texte) selon `schema`.
 * `instructions` décrit précisément ce qu'il faut lire et la règle « ne rien deviner ».
 */
export async function extractFromDocuments<S extends z.ZodType>(opts: {
  documents?: DocumentInput[];
  text?: string;
  instructions: string;
  schema: S;
  maxTokens?: number;
  timeoutMs?: number;
  /** Nouvel essai après une erreur passagère (1 par défaut ; 0 dans les tâches planifiées au temps compté) */
  maxRetries?: number;
}): Promise<{ data: z.infer<S>; model: string; inputTokens: number; outputTokens: number }> {
  const c = getClient();
  if (!c) throw new DocumentReadError("L'IA n'est pas configurée sur le serveur (clé ANTHROPIC_API_KEY absente).", "non_configure");
  const content: Anthropic.ContentBlockParam[] = [...(opts.documents ?? []).map(block)];
  if (opts.text) content.push({ type: "text", text: opts.text });
  content.push({ type: "text", text: opts.instructions });
  let res;
  try {
    res = await c.messages.parse(
      {
        model: serverEnv().AI_MODEL,
        max_tokens: opts.maxTokens ?? 4000,
        thinking: { type: "adaptive" },
        output_config: { effort: "low", format: zodOutputFormat(opts.schema) },
        messages: [{ role: "user", content }],
      },
      { timeout: opts.timeoutMs ?? 50_000, maxRetries: opts.maxRetries ?? 1 },
    );
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      const status = e.status ?? 0;
      throw new DocumentReadError(
        status === 400 ? "Document refusé par le service d'IA (format ou taille)." : `Service d'IA indisponible (erreur ${status || "réseau"}).`,
        status === 400 ? "illisible" : "service",
      );
    }
    if (e instanceof SyntaxError) throw new DocumentReadError("Réponse de l'IA incomplète.", "illisible");
    throw new DocumentReadError(`Lecture impossible : ${e instanceof Error ? e.message.slice(0, 160) : "erreur inconnue"}.`, "service");
  }
  if (res.stop_reason === "refusal") throw new DocumentReadError("L'IA a refusé de lire ce document.", "refus");
  if (res.stop_reason !== "end_turn" || res.parsed_output == null) {
    throw new DocumentReadError(`Réponse de l'IA incomplète (${res.stop_reason ?? "sans fin"}).`, "illisible");
  }
  return { data: res.parsed_output as z.infer<S>, model: res.model, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
}
