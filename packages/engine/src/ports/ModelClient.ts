/**
 * Port : accès au modèle. Le cœur ne connaît PAS l'API Anthropic ; il parle à cette interface.
 * L'adaptateur concret (AnthropicModelClient, côté serveur) mappe le rôle logique vers un id de
 * modèle et gère la chaîne de repli. Cela rend `runTurn` testable sans réseau.
 */

/** Rôle logique de l'appel. L'adaptateur choisit le modèle (et le repli) selon le rôle. */
export type ModelRole = "director" | "actor";

export interface ModelMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ModelRequest {
  role: ModelRole;
  system: string;
  messages: ModelMessage[];
  maxTokens?: number;
}

export interface ModelResponse {
  text: string;
  /** Id du modèle réellement utilisé après repli éventuel. */
  modelUsed: string;
}

export interface ModelClient {
  complete(req: ModelRequest): Promise<ModelResponse>;
}
