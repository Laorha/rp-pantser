import { query } from "@anthropic-ai/claude-agent-sdk";
import type { ModelClient, ModelRequest, ModelResponse } from "@rp/engine";
import { SUBSCRIPTION_CHAINS } from "../config.js";

/**
 * Adaptateur « abonnement » du port ModelClient.
 *
 * Au lieu d'une clé API facturée au token, il passe par le Claude Agent SDK, qui réutilise la
 * connexion Claude Code existante (abonnement Max). Aucune facturation à l'usage : ça consomme le
 * quota de l'abonnement.
 *
 * On l'utilise comme un simple générateur de texte : un seul tour, aucun outil, notre prompt
 * système en remplacement total du prompt par défaut, et aucun chargement des réglages du projet
 * (settingSources: []) — pour que la voix du personnage ne soit pas contaminée par l'environnement
 * Claude Code.
 *
 * La chaîne de repli par rôle (Fable → Opus → Sonnet → Haiku) est conservée : si un modèle n'est
 * pas disponible via l'abonnement, on descend la liste.
 */
export class SubscriptionModelClient implements ModelClient {
  async complete(req: ModelRequest): Promise<ModelResponse> {
    const chain = SUBSCRIPTION_CHAINS[req.role];
    const prompt = req.messages.map((m) => m.content).join("\n\n");
    let lastError: unknown;

    for (const entry of chain) {
      try {
        return await this.callOne(entry.id, req.system, prompt);
      } catch (err) {
        lastError = err;
        console.warn(
          `[abo:${req.role}] échec sur ${entry.id} (${describeError(err)}) → repli suivant`,
        );
      }
    }
    throw new Error(
      `Tous les modèles (abonnement) de la chaîne « ${req.role} » ont échoué. Dernière erreur : ${describeError(lastError)}`,
    );
  }

  private async callOne(model: string, system: string, prompt: string): Promise<ModelResponse> {
    const run = query({
      prompt,
      options: {
        model,
        systemPrompt: system, // chaîne = remplace entièrement le prompt système par défaut
        maxTurns: 1,
        allowedTools: [], // génération pure, aucun outil
        settingSources: [], // n'importe aucun réglage/CLAUDE.md du projet
      },
    });

    for await (const message of run) {
      // Une erreur côté modèle (ex. modèle indisponible) remonte sur le message assistant.
      if (message.type === "assistant" && message.error) {
        throw new Error(`erreur modèle : ${message.error}`);
      }
      if (message.type === "result") {
        if (message.subtype !== "success") {
          throw new Error(`résultat en échec : ${message.subtype}`);
        }
        const text = message.result.trim();
        if (!text) throw new Error("réponse vide");
        // Le SDK peut compter un petit appel Haiku auxiliaire dans modelUsage. Le vrai modèle de
        // génération est celui qui a produit le plus de tokens de sortie.
        const used = pickGeneratingModel(message.modelUsage, model);
        return { text, modelUsed: used };
      }
    }
    throw new Error("aucun résultat renvoyé par le SDK");
  }
}

/** Renvoie le modèle ayant produit le plus de tokens de sortie (ignore l'appel auxiliaire). */
function pickGeneratingModel(usage: Record<string, { outputTokens: number }>, fallback: string): string {
  let best: string | null = null;
  let bestOut = -1;
  for (const [id, u] of Object.entries(usage)) {
    if (u.outputTokens > bestOut) {
      bestOut = u.outputTokens;
      best = id;
    }
  }
  return best ?? fallback;
}

function describeError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

