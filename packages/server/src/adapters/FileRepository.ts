import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import type {
  CharacterInvariants,
  CharacterState,
  Repository,
  SceneMeta,
  SceneRole,
  SceneStatus,
  TurnSnapshot,
} from "@rp/engine";

const SEED_STATE = `— Confiance : à établir.
— Dernière fissure : aucune encore.
— Pression de rechute : —
— Révélé / encore caché : rien révélé.
— Fils ouverts : —
— Ce qu'il ne dira jamais de lui-même : (voir invariants gelés)`;

/**
 * Repository sur fichiers locaux. Markdown pour ce qu'un humain édite (invariants, état,
 * transcript), JSON pour les snapshots de tour.
 *
 * RÈGLE GELÉE : il n'existe AUCUNE méthode d'écriture des invariants. La machine ne peut pas,
 * structurellement, réécrire un `data/characters/<id>.md`.
 */
export class FileRepository implements Repository {
  constructor(private readonly dataDir: string) {}

  private charPath(id: string) {
    return path.join(this.dataDir, "characters", `${id}.md`);
  }
  private scenesDir() {
    return path.join(this.dataDir, "scenes");
  }
  private sceneDir(sceneId: string) {
    return path.join(this.scenesDir(), sceneId);
  }
  private statePath(sceneId: string, characterId: string) {
    return path.join(this.sceneDir(sceneId), `state-${characterId}.md`);
  }
  private turnsDir(sceneId: string) {
    return path.join(this.sceneDir(sceneId), "turns");
  }
  private transcriptPath(sceneId: string) {
    return path.join(this.sceneDir(sceneId), "transcript.md");
  }
  private crystallizedPath(sceneId: string, characterId: string) {
    return path.join(this.sceneDir(sceneId), `crystallized-${characterId}.md`);
  }
  /** État relationnel PORTÉ d'une scène à l'autre, par personnage (envers le joueur). */
  private carryPath(characterId: string) {
    return path.join(this.dataDir, "state", `${characterId}.md`);
  }

  // — Personnages —

  async loadInvariants(characterId: string): Promise<CharacterInvariants> {
    const file = await fs.readFile(this.charPath(characterId), "utf8");
    const parsed = matter(file);
    const name = (parsed.data?.name as string | undefined) ?? characterId;
    const loveInterest = Boolean(parsed.data?.loveInterest);
    // Le corps se scinde sur le marqueur INCONSCIENT : avant = conscient (acteur + directeur),
    // après = inconscient (directeur seul, jamais l'acteur). Le background vit dans un fichier à part.
    const [conscient, inconscient] = splitStrata(parsed.content);
    const background = await this.readBackground(characterId);
    return {
      id: characterId,
      name,
      loveInterest,
      conscient,
      background: background ?? undefined,
      inconscient: inconscient || undefined,
    };
  }

  private backgroundPath(id: string) {
    return path.join(this.dataDir, "background", `${id}.md`);
  }
  private async readBackground(id: string): Promise<string | null> {
    try {
      const t = (await fs.readFile(this.backgroundPath(id), "utf8")).trim();
      return t || null;
    } catch {
      return null;
    }
  }
  /** Écrit le background (conscient MUTABLE). Le directeur (via chat) ou l'humaine peuvent l'écrire. */
  async saveBackground(id: string, notes: string): Promise<void> {
    await fs.mkdir(path.join(this.dataDir, "background"), { recursive: true });
    await fs.writeFile(this.backgroundPath(id), `${notes.trim()}\n`, "utf8");
  }

  async listCharacters(): Promise<Array<{ id: string; name: string }>> {
    const dir = path.join(this.dataDir, "characters");
    const entries = await safeReaddir(dir);
    const out: Array<{ id: string; name: string }> = [];
    for (const f of entries) {
      if (!f.endsWith(".md")) continue;
      const id = f.slice(0, -3);
      const { name } = await this.loadInvariants(id);
      out.push({ id, name });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  // — Scènes —

  async createScene(input: {
    title: string;
    participantIds: string[];
    role?: SceneRole;
    playerName?: string;
    frame?: string;
    hidden?: string;
    genrePrimary?: string;
    genreSecondary?: string;
  }): Promise<SceneMeta> {
    const id = `${slugify(input.title) || "scene"}-${Date.now().toString(36)}`;
    const meta: SceneMeta = {
      id,
      title: input.title,
      participantIds: input.participantIds,
      role: input.role,
      playerName: input.playerName?.trim() || undefined,
      frame: input.frame?.trim() || undefined,
      hidden: input.hidden?.trim() || undefined,
      genrePrimary: input.genrePrimary?.trim() || undefined,
      genreSecondary: input.genreSecondary?.trim() || undefined,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    await fs.mkdir(this.turnsDir(id), { recursive: true });
    await fs.writeFile(
      path.join(this.sceneDir(id), "meta.json"),
      JSON.stringify(meta, null, 2),
      "utf8",
    );
    // État initial : repris de l'état PORTÉ du perso (accumulation inter-scènes) s'il existe,
    // sinon le seed neuf. C'est ce qui fait avancer l'AXE 3 sur la durée.
    for (const cid of input.participantIds) {
      const carried = await this.readCarry(cid);
      await this.saveState(id, { characterId: cid, notes: carried ?? SEED_STATE });
    }
    await fs.writeFile(this.transcriptPath(id), `# ${input.title}\n\n`, "utf8");
    return meta;
  }

  private async readCarry(characterId: string): Promise<string | null> {
    try {
      const notes = (await fs.readFile(this.carryPath(characterId), "utf8")).trim();
      return notes || null;
    } catch {
      return null;
    }
  }

  async loadScene(sceneId: string): Promise<SceneMeta> {
    const raw = await fs.readFile(path.join(this.sceneDir(sceneId), "meta.json"), "utf8");
    return JSON.parse(raw) as SceneMeta;
  }

  async setSceneStatus(sceneId: string, status: SceneStatus): Promise<void> {
    const meta = await this.loadScene(sceneId);
    meta.status = status;
    await fs.writeFile(
      path.join(this.sceneDir(sceneId), "meta.json"),
      JSON.stringify(meta, null, 2),
      "utf8",
    );
  }

  // — Authoring de fiche perso (action HUMAINE, hors du port Repository) —

  /** Charge une fiche perso pour édition (conscient, inconscient, background, LI). */
  async getCharacterSheet(id: string): Promise<{
    id: string;
    name: string;
    conscient: string;
    inconscient: string;
    background: string;
    loveInterest: boolean;
  }> {
    const inv = await this.loadInvariants(id);
    return {
      id: inv.id,
      name: inv.name,
      conscient: inv.conscient,
      inconscient: inv.inconscient ?? "",
      background: inv.background ?? "",
      loveInterest: Boolean(inv.loveInterest),
    };
  }

  async characterExists(id: string): Promise<boolean> {
    try {
      await fs.access(this.charPath(id));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Écrit/écrase une fiche perso (invariants). Réservé à l'édition HUMAINE via l'UI — n'est jamais
   * appelé par le cœur ni pendant un tour. Le nom va en frontmatter, le reste est le corps verbatim.
   */
  async saveCharacterSheet(input: {
    id: string;
    name: string;
    conscient: string;
    inconscient?: string;
    loveInterest?: boolean;
  }): Promise<{ id: string; name: string }> {
    const dir = path.join(this.dataDir, "characters");
    await fs.mkdir(dir, { recursive: true });
    const inconscient = input.inconscient?.trim();
    const body = inconscient
      ? `${input.conscient.trim()}\n\n${INCONSCIENT_MARKER}\n${inconscient}\n`
      : `${input.conscient.trim()}\n`;
    const front = matter.stringify(`\n${body}`, {
      name: input.name.trim(),
      loveInterest: Boolean(input.loveInterest),
    });
    await fs.writeFile(this.charPath(input.id), front, "utf8");
    return { id: input.id, name: input.name.trim() };
  }

  async listScenes(): Promise<SceneMeta[]> {
    const dirs = await safeReaddir(this.scenesDir());
    const out: SceneMeta[] = [];
    for (const d of dirs) {
      try {
        out.push(await this.loadScene(d));
      } catch {
        // dossier sans meta.json valide — ignoré
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // — État mobile —

  async loadState(sceneId: string, characterId: string): Promise<CharacterState> {
    try {
      const notes = await fs.readFile(this.statePath(sceneId, characterId), "utf8");
      return { characterId, notes: notes.trim() };
    } catch {
      return { characterId, notes: SEED_STATE };
    }
  }

  async saveState(sceneId: string, state: CharacterState): Promise<void> {
    await fs.mkdir(this.sceneDir(sceneId), { recursive: true });
    await fs.writeFile(this.statePath(sceneId, state.characterId), `${state.notes.trim()}\n`, "utf8");
  }

  // — Tours (snapshots figés) —

  async appendTurn(sceneId: string, turn: TurnSnapshot): Promise<void> {
    await fs.mkdir(this.turnsDir(sceneId), { recursive: true });
    const name = `${String(turn.index).padStart(4, "0")}.json`;
    await fs.writeFile(
      path.join(this.turnsDir(sceneId), name),
      JSON.stringify(turn, null, 2),
      "utf8",
    );
  }

  async listTurns(sceneId: string): Promise<TurnSnapshot[]> {
    const files = (await safeReaddir(this.turnsDir(sceneId)))
      .filter((f) => f.endsWith(".json"))
      .sort();
    const out: TurnSnapshot[] = [];
    for (const f of files) {
      const raw = await fs.readFile(path.join(this.turnsDir(sceneId), f), "utf8");
      out.push(JSON.parse(raw) as TurnSnapshot);
    }
    return out;
  }

  // — Transcript de jeu —

  async appendTranscript(sceneId: string, markdown: string): Promise<void> {
    await fs.mkdir(this.sceneDir(sceneId), { recursive: true });
    await fs.appendFile(this.transcriptPath(sceneId), markdown, "utf8");
  }

  async loadTranscript(sceneId: string): Promise<string> {
    try {
      return await fs.readFile(this.transcriptPath(sceneId), "utf8");
    } catch {
      return "";
    }
  }

  // — Reprise (phase 2) : tronquer + reconstruire —

  /** Supprime les snapshots de tour dont l'index est >= fromIndex (1-based). */
  async deleteTurnsFrom(sceneId: string, fromIndex: number): Promise<void> {
    const files = (await safeReaddir(this.turnsDir(sceneId))).filter((f) => f.endsWith(".json"));
    for (const f of files) {
      const idx = Number(f.slice(0, -5));
      if (Number.isFinite(idx) && idx >= fromIndex) {
        await fs.rm(path.join(this.turnsDir(sceneId), f));
      }
    }
  }

  /** Reconstruit le transcript à partir des tours restants (après une troncature). */
  async rebuildTranscript(sceneId: string): Promise<void> {
    const meta = await this.loadScene(sceneId);
    const playerLabel = meta.playerName?.trim() || "Joueur";
    const turns = await this.listTurns(sceneId);
    const names = new Map<string, string>();
    let md = `# ${meta.title}\n\n`;
    for (const t of turns) {
      let name = names.get(t.characterId);
      if (!name) {
        name = (await this.loadInvariants(t.characterId)).name;
        names.set(t.characterId, name);
      }
      md += formatTurnBlock(t, playerLabel, name);
    }
    await fs.writeFile(this.transcriptPath(sceneId), md, "utf8");
  }

  // — Cristallisation + report inter-scènes (phase 2) —

  private async writeCarry(characterId: string, notes: string): Promise<void> {
    await fs.mkdir(path.join(this.dataDir, "state"), { recursive: true });
    await fs.writeFile(this.carryPath(characterId), `${notes.trim()}\n`, "utf8");
  }

  /** Fin de scène : fige l'état consolidé (par perso) + le reporte comme état porté. */
  async crystallize(sceneId: string): Promise<CharacterState[]> {
    const meta = await this.loadScene(sceneId);
    const out: CharacterState[] = [];
    for (const cid of meta.participantIds) {
      const st = await this.loadState(sceneId, cid);
      await fs.writeFile(this.crystallizedPath(sceneId, cid), `${st.notes.trim()}\n`, "utf8");
      await this.writeCarry(cid, st.notes);
      out.push(st);
    }
    await this.setSceneStatus(sceneId, "crystallized");
    return out;
  }

  /** Lit l'état cristallisé (par perso) ; repli sur l'état courant si pas encore cristallisé. */
  async getCrystallized(sceneId: string): Promise<CharacterState[]> {
    const meta = await this.loadScene(sceneId);
    const out: CharacterState[] = [];
    for (const cid of meta.participantIds) {
      try {
        const notes = (await fs.readFile(this.crystallizedPath(sceneId, cid), "utf8")).trim();
        out.push({ characterId: cid, notes });
      } catch {
        out.push(await this.loadState(sceneId, cid));
      }
    }
    return out;
  }

  /** Édition manuelle de l'état consolidé : met à jour le cristallisé ET l'état porté. */
  async saveCrystallized(sceneId: string, characterId: string, notes: string): Promise<void> {
    await fs.writeFile(this.crystallizedPath(sceneId, characterId), `${notes.trim()}\n`, "utf8");
    await this.writeCarry(characterId, notes);
  }
}

/** Formate un tour pour le transcript (réutilisé à la reconstruction et à l'écriture courante). */
export function formatTurnBlock(turn: TurnSnapshot, playerLabel: string, characterName: string): string {
  if (turn.kind === "aftermath") {
    return `*(POV — ${characterName}, après le départ de ${playerLabel})*\n\n${turn.actorReply}\n\n`;
  }
  const playerLine = turn.playerInput.trim() ? `**${playerLabel} :** ${turn.playerInput}\n\n` : "";
  return `${playerLine}**${characterName} :** ${turn.actorReply}\n\n`;
}

/** Marqueur qui sépare, dans la fiche, le conscient (partagé) de l'inconscient (directeur seul). */
const INCONSCIENT_MARKER = "<!--INCONSCIENT-->";
/** Ancien marqueur, encore reconnu en lecture pour les fiches existantes. */
const LEGACY_MARKER = "<!--FAILLES-->";

/** Sépare le corps en [conscient, inconscient]. Sans marqueur, tout est conscient. */
function splitStrata(content: string): [string, string] {
  const marker = content.includes(INCONSCIENT_MARKER)
    ? INCONSCIENT_MARKER
    : content.includes(LEGACY_MARKER)
      ? LEGACY_MARKER
      : null;
  if (!marker) return [content.trim(), ""];
  const idx = content.indexOf(marker);
  return [content.slice(0, idx).trim(), content.slice(idx + marker.length).trim()];
}

async function safeReaddir(dir: string): Promise<string[]> {
  try {
    return await fs.readdir(dir);
  } catch {
    return [];
  }
}

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // retire les diacritiques combinants
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
