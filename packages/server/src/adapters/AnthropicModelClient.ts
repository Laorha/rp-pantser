import Anthropic from "@anthropic-ai/sdk";
import type { ModelClient, ModelRequest, ModelResponse } from "@rp/engine";
import { API_CHAINS, type ModelEntry } from "../config.js";

/**
 * Adaptateur Anthropic du port ModelClient.
 *
 * Implémente la chaîne de repli par rôle (Fable → Opus → Sonnet → Haiku) : on tente le modèle
 * préféré ; en cas d'échec (indisponibilité, refus du classificateur, erreur réseau), on descend
 * la liste. La clé API est injectée ici, jamais dans le cœur.
 *
 * Pas de `temperature`/`top_p` : Opus 4.8 et Fable 5 les rejettent (400). La profondeur de pensée
 * est gérée par `thinking: {type:"adaptive"}` quand le modèle le supporte ; pour Fable (pensée
 * toujours active) on n'envoie aucun bloc `thinking`.
 */
export class AnthropicModelClient implements ModelClient {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    const chain = API_CHAINS[req.role];
    let lastError: unknown;

    for (const entry of chain) {
      try {
        return await this.callOne(entry, req);
      } catch (err) {
        lastError = err;
        // On journalise et on tente le modèle suivant de la chaîne.
        console.warn(
          `[model:${req.role}] échec sur ${entry.id} (${describeError(err)}) → repli suivant`,
        );
      }
    }
    throw new Error(
      `Tous les modèles de la chaîne « ${req.role} » ont échoué. Dernière erreur : ${describeError(lastError)}`,
    );
  }

  private async callOne(entry: ModelEntry, req: ModelRequest): Promise<ModelResponse> {
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: entry.id,
      max_tokens: req.maxTokens ?? 1500,
      system: req.system,
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    };
    // Pensée adaptative seulement si le modèle l'accepte explicitement. Pour Fable, la pensée
    // est toujours active : on n'envoie rien (un `thinking` explicite est rejeté).
    if (entry.adaptiveThinking) {
      params.thinking = { type: "adaptive" };
    }

    const res = await this.client.messages.create(params);

    // Refus du classificateur de sécurité : on le traite comme un échec pour basculer vers le
    // modèle suivant de la chaîne (généralement Opus, sans ces classificateurs).
    if (res.stop_reason === "refusal") {
      throw new Error(`refus du classificateur (${res.stop_details?.category ?? "?"})`);
    }

    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    if (!text) {
      throw new Error(`réponse vide de ${entry.id} (stop_reason=${res.stop_reason})`);
    }

    return { text, modelUsed: res.model ?? entry.id };
  }
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.APIError) return `${err.status ?? "?"} ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}
