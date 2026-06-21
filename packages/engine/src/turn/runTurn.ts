import type {
  CharacterInvariants,
  CharacterState,
  DialogueLine,
  DirectorNote,
  SceneContext,
  TurnMode,
} from "../model/types.js";
import type { ModelClient } from "../ports/ModelClient.js";
import { buildDirectorMessages, buildDirectorSystem } from "../prompts/director.js";
import { buildActorMessages, buildActorSystem } from "../prompts/actor.js";
import { parseDirectorNote } from "./parseDirectorNote.js";

export interface RunTurnInput {
  /** Invariants gelés, réinjectés verbatim dans les deux appels. */
  invariants: CharacterInvariants;
  /** État mobile courant. */
  state: CharacterState;
  /** Historique récent du dialogue (le cœur ne décide pas de la fenêtre ; l'appelant la coupe). */
  recentHistory: DialogueLine[];
  /**
   * Le dernier coup du joueur (le personnage que le système ne joue jamais).
   * Omis / vide → mode OUVERTURE : le personnage entre dans la scène de lui-même.
   */
  playerInput?: string;
  /** Contexte de scène (cadre, tonalité, nom du joueur) injecté dans les deux appels. */
  context?: SceneContext;
  /**
   * Nature du tour. Par défaut : "play" si un coup du joueur est fourni, sinon "open".
   * "aftermath" force le POV gardé d'après-coup.
   */
  mode?: TurnMode;
}

export interface RunTurnResult {
  /** Le carnet du directeur (à figer dans le snapshot, révélable au réglage). */
  directorNote: DirectorNote;
  /** La réplique de l'acteur, en voix. */
  actorReply: string;
  /** Nouvel état mobile, issu du carnet du directeur. */
  newState: CharacterState;
  /** Modèles réellement utilisés (après repli éventuel). */
  models: { director: string; actor: string };
}

/**
 * LE CYCLE DE TOUR — deux appels, jamais un.
 *
 *   1. Directeur (appel n°1) : diagnostic froid + consigne + état mis à jour.
 *   2. Acteur (appel n°2)    : la réplique, en voix, qui exécute la consigne.
 *
 * Ordre strict, séparation stricte. Le cœur ne persiste rien (aucune I/O) : il rend le résultat,
 * l'appelant (serveur) le fige via le Repository.
 *
 * Invariant de conception : `invariants` n'est jamais modifié ici. Il est seulement lu et réinjecté.
 */
export async function runTurn(model: ModelClient, input: RunTurnInput): Promise<RunTurnResult> {
  const { invariants, state, recentHistory, playerInput, context } = input;
  const mode: TurnMode = input.mode ?? (playerInput?.trim() ? "play" : "open");
  const playerName = context?.playerName;

  // — Appel n°1 : le directeur —
  // Pas de température : les modèles cibles (Opus 4.8, Fable 5) la rejettent (400).
  // La profondeur de raisonnement est gérée par l'adaptateur (thinking adaptatif).
  const directorRes = await model.complete({
    role: "director",
    system: buildDirectorSystem(invariants, context),
    messages: buildDirectorMessages({
      state,
      recentHistory,
      playerInput,
      characterName: invariants.name,
      playerName,
      mode,
    }),
    maxTokens: 1500,
  });

  const directorNote = parseDirectorNote(directorRes.text);

  // — Appel n°2 : l'acteur (exécute la consigne, ne voit pas le diagnostic) —
  // L'acteur ne reçoit QUE le perçu (paroles + observable), jamais le for intérieur du joueur.
  // Le directeur a filtré ; à défaut de bloc <percu>, repli sur le texte brut.
  const perceivedMove = mode === "play" ? (directorNote.perceived ?? playerInput) : playerInput;
  const actorRes = await model.complete({
    role: "actor",
    system: buildActorSystem(invariants, directorNote.instruction, context),
    messages: buildActorMessages({
      recentHistory,
      playerInput: perceivedMove,
      characterName: invariants.name,
      playerName,
      mode,
    }),
    maxTokens: 1500,
  });

  const newState: CharacterState = {
    characterId: invariants.id,
    notes: directorNote.updatedState,
  };

  return {
    directorNote,
    actorReply: actorRes.text.trim(),
    newState,
    models: { director: directorRes.modelUsed, actor: actorRes.modelUsed },
  };
}
