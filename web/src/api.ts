// Petit client HTTP vers le serveur local. Tout passe par /api (proxifié par Vite).

export interface CharacterRef {
  id: string;
  name: string;
}

export type SceneRole = "principal" | "secondaire" | "antagoniste" | "allie" | "tertiaire";

export interface SceneMeta {
  id: string;
  title: string;
  participantIds: string[];
  role?: SceneRole;
  playerName?: string;
  frame?: string;
  hidden?: string;
  genrePrimary?: string;
  genreSecondary?: string;
  status: "open" | "crystallized";
  createdAt: string;
}

export interface CharacterSheet {
  id: string;
  name: string;
  conscient: string;
  inconscient: string;
  background: string;
  loveInterest: boolean;
}

export interface NewSceneInput {
  title: string;
  participantIds: string[];
  role?: SceneRole;
  playerName?: string;
  frame?: string;
  hidden?: string;
  genrePrimary?: string;
  genreSecondary?: string;
}

export interface EndResult {
  meta: SceneMeta;
  crystallized: CharacterState[];
}

export interface CharacterState {
  characterId: string;
  notes: string;
}

export interface DirectorNote {
  diagnosis: string;
  instruction: string;
  updatedState: string;
}

export type TurnMode = "play" | "open" | "aftermath";

export interface TurnSnapshot {
  index: number;
  characterId: string;
  kind?: TurnMode;
  playerInput: string;
  directorNote: DirectorNote;
  actorReply: string;
  stateAfter: string;
  models: { director: string; actor: string };
  createdAt: string;
}

export interface SceneFull {
  meta: SceneMeta;
  states: CharacterState[];
  turns: TurnSnapshot[];
  transcript: string;
}

export interface TurnResult {
  turnIndex: number;
  actorReply: string;
  directorNote: DirectorNote;
  state: string;
  models: { director: string; actor: string };
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.error ?? detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listCharacters: () => req<CharacterRef[]>("/api/characters"),
  getCharacter: (id: string) => req<CharacterSheet>(`/api/characters/${id}`),
  createCharacter: (
    name: string,
    conscient: string,
    inconscient: string,
    loveInterest: boolean,
  ) =>
    req<CharacterRef>("/api/characters", {
      method: "POST",
      body: JSON.stringify({ name, conscient, inconscient, loveInterest }),
    }),
  updateCharacter: (
    id: string,
    name: string,
    conscient: string,
    inconscient: string,
    loveInterest: boolean,
  ) =>
    req<CharacterRef>(`/api/characters/${id}`, {
      method: "PUT",
      body: JSON.stringify({ name, conscient, inconscient, loveInterest }),
    }),
  saveBackground: (id: string, notes: string) =>
    req<{ ok: true }>(`/api/characters/${id}/background`, {
      method: "PUT",
      body: JSON.stringify({ notes }),
    }),
  listScenes: () => req<SceneMeta[]>("/api/scenes"),
  createScene: (input: NewSceneInput) =>
    req<SceneMeta>("/api/scenes", { method: "POST", body: JSON.stringify(input) }),
  loadScene: (id: string) => req<SceneFull>(`/api/scenes/${id}`),
  endScene: (id: string) => req<EndResult>(`/api/scenes/${id}/end`, { method: "POST" }),
  saveCrystallized: (id: string, characterId: string, notes: string) =>
    req<{ ok: true }>(`/api/scenes/${id}/crystallized`, {
      method: "PUT",
      body: JSON.stringify({ characterId, notes }),
    }),
  replayTurn: (id: string, fromIndex?: number, playerInput?: string) =>
    req<TurnResult>(`/api/scenes/${id}/replay`, {
      method: "POST",
      body: JSON.stringify({ fromIndex, playerInput }),
    }),
  playTurn: (id: string, playerInput: string, characterId?: string) =>
    req<TurnResult>(`/api/scenes/${id}/turn`, {
      method: "POST",
      body: JSON.stringify({ playerInput, characterId }),
    }),
  openScene: (id: string, characterId?: string) =>
    req<TurnResult>(`/api/scenes/${id}/open`, {
      method: "POST",
      body: JSON.stringify({ characterId }),
    }),
  requestPov: (id: string, characterId?: string) =>
    req<TurnResult>(`/api/scenes/${id}/pov`, {
      method: "POST",
      body: JSON.stringify({ characterId }),
    }),
};
