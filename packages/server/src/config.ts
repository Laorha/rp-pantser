import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Racine du projet = rp-engine/ (deux niveaux au-dessus de packages/server/src).
const projectRoot = path.resolve(__dirname, "..", "..", "..");

const anthropicApiKey = process.env.ANTHROPIC_API_KEY ?? "";

/**
 * Source des modèles :
 *   - "subscription" : via le Claude Agent SDK, sur ton abonnement Claude (pas de facturation au
 *     token). C'est le défaut quand aucune clé API n'est présente.
 *   - "api" : via une clé API Anthropic (facturée au token).
 * Forçable avec MODEL_PROVIDER=subscription|api.
 */
const modelProvider: "subscription" | "api" =
  (process.env.MODEL_PROVIDER as "subscription" | "api" | undefined) ??
  (anthropicApiKey ? "api" : "subscription");

export const config = {
  port: Number(process.env.PORT ?? 8787),
  /** La clé n'est lue qu'ici, côté serveur. Jamais exposée au navigateur. */
  anthropicApiKey,
  modelProvider,
  /** Dossier de sauvegarde local. */
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(projectRoot, "data"),
};

/**
 * Chaînes de repli par rôle. L'acteur préfère Fable 5 (la voix) ; le directeur préfère Opus
 * (le raisonnement froid). Si un modèle est indisponible, on descend la liste : Fable → Opus →
 * Sonnet → Haiku. Chaque entrée déclare ses capacités API pour éviter les 400 :
 *   - sampling : accepte temperature/top_p (on ne s'en sert pas, mais on documente).
 *   - adaptiveThinking : accepte `thinking: {type:"adaptive"}`.
 *   - thinkingAlwaysOn : la pensée est toujours active ; ne PAS envoyer de bloc `thinking`.
 */
export interface ModelEntry {
  id: string;
  adaptiveThinking: boolean;
  thinkingAlwaysOn: boolean;
}

const FABLE: ModelEntry = { id: "claude-fable-5", adaptiveThinking: false, thinkingAlwaysOn: true };
const OPUS: ModelEntry = { id: "claude-opus-4-8", adaptiveThinking: true, thinkingAlwaysOn: false };
const SONNET: ModelEntry = { id: "claude-sonnet-4-6", adaptiveThinking: true, thinkingAlwaysOn: false };
const HAIKU: ModelEntry = {
  id: "claude-haiku-4-5-20251001",
  adaptiveThinking: false,
  thinkingAlwaysOn: false,
};

/**
 * Voie API (clé facturée au token) : l'acteur démarre à Fable (la voix), le directeur à Opus.
 */
export const API_CHAINS: Record<"director" | "actor", ModelEntry[]> = {
  director: [OPUS, SONNET, HAIKU],
  actor: [FABLE, OPUS, SONNET, HAIKU],
};

/**
 * Voie abonnement (Claude Agent SDK) : Fable n'y est pas accessible (rate_limit), et la sélection
 * fine de modèle n'est fiable que pour Opus. On reste donc sur Opus des deux côtés, Haiku en
 * ultime repli. La règle des deux appels (directeur ≠ acteur) tient quand même : c'est la
 * séparation des rôles qui compte, pas une diversité de modèles.
 */
export const SUBSCRIPTION_CHAINS: Record<"director" | "actor", ModelEntry[]> = {
  director: [OPUS, HAIKU],
  actor: [OPUS, HAIKU],
};
