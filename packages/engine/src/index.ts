// Surface publique du cœur. L'extérieur (serveur, UI, tests) n'importe que d'ici.

// Modèle de données
export type {
  CharacterInvariants,
  CharacterState,
  DialogueLine,
  DirectorNote,
  TurnSnapshot,
  SceneMeta,
  SceneStatus,
  SceneRole,
  SceneContext,
  TurnMode,
} from "./model/types.js";

// Ports (interfaces à brancher depuis l'extérieur)
export type {
  ModelClient,
  ModelRequest,
  ModelResponse,
  ModelMessage,
  ModelRole,
} from "./ports/ModelClient.js";
export type { Repository } from "./ports/Repository.js";
export type { TranscriptionService } from "./ports/TranscriptionService.js";

// Cycle de tour
export { runTurn } from "./turn/runTurn.js";
export type { RunTurnInput, RunTurnResult } from "./turn/runTurn.js";
export { parseDirectorNote } from "./turn/parseDirectorNote.js";

// Prompts (exposés pour inspection / tests / réglage futur)
export { buildDirectorSystem, buildDirectorMessages } from "./prompts/director.js";
export { buildActorSystem, buildActorMessages } from "./prompts/actor.js";
export { READING_GRID, DIRECTOR_TAGS } from "./prompts/rules.js";
