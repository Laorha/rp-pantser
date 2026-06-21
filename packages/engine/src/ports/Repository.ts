import type {
  CharacterInvariants,
  CharacterState,
  SceneMeta,
  SceneRole,
  SceneStatus,
  TurnSnapshot,
} from "../model/types.js";

/**
 * Port : persistance. Le cœur ne sait pas si c'est des fichiers, une base, du cloud.
 *
 * NOTE DE CONCEPTION — la machine ne touche jamais aux invariants : ce port (celui que voit le
 * cœur) n'expose AUCUNE écriture d'invariants. `loadInvariants` existe ; pas de `saveInvariants`.
 * L'édition d'une fiche perso est une action HUMAINE, via l'UI ; elle passe par une méthode dédiée
 * de l'adaptateur concret (FileRepository.saveCharacterSheet), hors de ce port — donc inatteignable
 * depuis `runTurn`. Quand l'auth viendra, on ajoutera un `userId` au scoping ici, sans toucher au cœur.
 */
export interface Repository {
  // — Personnages —
  /** Charge les invariants GELÉS (lecture seule, verbatim). */
  loadInvariants(characterId: string): Promise<CharacterInvariants>;
  listCharacters(): Promise<Array<{ id: string; name: string }>>;

  // — Scènes —
  createScene(input: {
    title: string;
    participantIds: string[];
    role?: SceneRole;
    playerName?: string;
    frame?: string;
    hidden?: string;
    genrePrimary?: string;
    genreSecondary?: string;
  }): Promise<SceneMeta>;
  loadScene(sceneId: string): Promise<SceneMeta>;
  listScenes(): Promise<SceneMeta[]>;
  setSceneStatus(sceneId: string, status: SceneStatus): Promise<void>;

  // — État mobile (qualitatif) —
  loadState(sceneId: string, characterId: string): Promise<CharacterState>;
  /** Écrit l'état mobile. Appelé après le carnet du directeur (le seul à y avoir droit). */
  saveState(sceneId: string, state: CharacterState): Promise<void>;

  // — Tours (snapshots figés → reprise) —
  appendTurn(sceneId: string, turn: TurnSnapshot): Promise<void>;
  listTurns(sceneId: string): Promise<TurnSnapshot[]>;

  // — Transcript de jeu (lecture humaine) —
  appendTranscript(sceneId: string, markdown: string): Promise<void>;
  loadTranscript(sceneId: string): Promise<string>;
}
