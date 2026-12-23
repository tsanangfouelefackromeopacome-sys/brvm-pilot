/** Abstraction du fournisseur d'IA : l'application ne dépend que de cette interface. */
export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiResult {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Le modèle a décliné la demande (politique de sécurité) */
  refused: boolean;
  /** Réponse tronquée par la limite de longueur */
  truncated: boolean;
}

export interface AiRequest {
  /** Partie stable du prompt système (mise en cache côté fournisseur) */
  system: string;
  /** Contexte variable (utilisateur, date, portefeuille autorisé) */
  context?: string;
  messages: AiChatMessage[];
  maxTokens: number;
  /** Profondeur de réflexion : « low » = le plus rapide et le moins coûteux (défaut : medium) */
  effort?: AiEffort;
  signal?: AbortSignal;
}

export type AiEffort = "low" | "medium" | "high";

export interface AiProvider {
  readonly id: string;
  readonly model: string;
  /** Génère une réponse en flux ; onText reçoit chaque fragment de texte. */
  stream(req: AiRequest, onText: (delta: string) => void): Promise<AiResult>;
  /** Génère une réponse complète (suggestions éditoriales, etc.). */
  complete(req: AiRequest): Promise<AiResult>;
}

/** Erreur fournisseur traduite en message affichable. */
export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly kind: "configuration" | "saturation" | "indisponible" | "requete",
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
