import { Router } from "express";
import { z } from "zod";
import {
  runTurn,
  type DialogueLine,
  type ModelClient,
  type TurnMode,
  type TurnSnapshot,
} from "@rp/engine";
import { type FileRepository, formatTurnBlock } from "../adapters/FileRepository.js";

const SCENE_ROLES = ["principal", "secondaire", "antagoniste", "allie", "tertiaire"] as const;

/** Fenêtre d'historique récent (en nombre de tours) passée aux deux appels. */
const HISTORY_WINDOW = 8;

/** Erreur HTTP avec code de statut, honorée par le gestionnaire d'erreurs central. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function createScenesRouter(deps: { repo: FileRepository; model: ModelClient }): Router {
  const { repo, model } = deps;
  const router = Router();

  // — Personnages disponibles —
  router.get("/characters", async (_req, res, next) => {
    try {
      res.json(await repo.listCharacters());
    } catch (e) {
      next(e);
    }
  });

  // — Scènes —
  router.get("/scenes", async (_req, res, next) => {
    try {
      res.json(await repo.listScenes());
    } catch (e) {
      next(e);
    }
  });

  const createSceneBody = z.object({
    title: z.string().trim().min(1),
    participantIds: z.array(z.string().trim().min(1)).min(1),
    role: z.enum(SCENE_ROLES).optional(),
    playerName: z.string().trim().optional(),
    frame: z.string().trim().optional(),
    hidden: z.string().trim().optional(),
    genrePrimary: z.string().trim().optional(),
    genreSecondary: z.string().trim().optional(),
  });

  router.post("/scenes", async (req, res, next) => {
    try {
      const body = createSceneBody.parse(req.body);
      const meta = await repo.createScene(body);
      res.status(201).json(meta);
    } catch (e) {
      next(e);
    }
  });

  // — FIN DE SCÈNE : c'est l'utilisatrice qui clôt (jamais le système). Cristallise l'état consolidé
  // (par perso) et le reporte comme état porté pour les scènes suivantes. Renvoie l'état à ajuster. —
  router.post("/scenes/:id/end", async (req, res, next) => {
    try {
      const crystallized = await repo.crystallize(req.params.id);
      const meta = await repo.loadScene(req.params.id);
      res.json({ meta, crystallized });
    } catch (e) {
      next(e);
    }
  });

  // État consolidé (cristallisé) — lecture / édition manuelle (met aussi à jour l'état porté).
  router.get("/scenes/:id/crystallized", async (req, res, next) => {
    try {
      res.json(await repo.getCrystallized(req.params.id));
    } catch (e) {
      next(e);
    }
  });

  const crystEditBody = z.object({
    characterId: z.string().trim().min(1),
    notes: z.string().trim().min(1),
  });
  router.put("/scenes/:id/crystallized", async (req, res, next) => {
    try {
      const { characterId, notes } = crystEditBody.parse(req.body);
      await repo.saveCrystallized(req.params.id, characterId, notes);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  // Charge une scène complète pour l'UI (meta + état par perso + tours + transcript).
  router.get("/scenes/:id", async (req, res, next) => {
    try {
      const meta = await repo.loadScene(req.params.id);
      const states = await Promise.all(
        meta.participantIds.map((cid) => repo.loadState(meta.id, cid)),
      );
      const turns = await repo.listTurns(meta.id);
      const transcript = await repo.loadTranscript(meta.id);
      res.json({ meta, states, turns, transcript });
    } catch (e) {
      next(e);
    }
  });

  router.get("/scenes/:id/turns", async (req, res, next) => {
    try {
      res.json(await repo.listTurns(req.params.id));
    } catch (e) {
      next(e);
    }
  });

  // Exécute un tour (directeur → acteur) et persiste. mode : "play" | "open" | "aftermath".
  async function executeAndPersist(
    sceneId: string,
    characterId: string | undefined,
    mode: TurnMode,
    playerInput?: string,
  ) {
    const meta = await repo.loadScene(sceneId);
    // Phase 1 : un seul perso actif (le premier participant par défaut).
    const activeId = characterId ?? meta.participantIds[0];
    if (!activeId) throw new HttpError(400, "La scène n'a aucun participant.");

    const invariants = await repo.loadInvariants(activeId);
    const state = await repo.loadState(sceneId, activeId);
    const turns = await repo.listTurns(sceneId);
    const recentHistory = buildRecentHistory(turns, activeId);

    // Contexte de scène (cadre, tonalité, nom du joueur, rôle, love interest) injecté aux deux appels.
    const context = {
      frame: meta.frame,
      hidden: meta.hidden,
      genrePrimary: meta.genrePrimary,
      genreSecondary: meta.genreSecondary,
      playerName: meta.playerName,
      role: meta.role,
      loveInterest: invariants.loveInterest,
    };

    // Le cœur orchestre les deux appels ; il ne persiste rien.
    const result = await runTurn(model, {
      invariants,
      state,
      recentHistory,
      playerInput,
      context,
      mode,
    });

    const snapshot: TurnSnapshot = {
      index: turns.length + 1,
      characterId: activeId,
      kind: mode,
      playerInput: mode === "play" ? (playerInput?.trim() ?? "") : "",
      perceived: result.directorNote.perceived,
      directorNote: result.directorNote,
      actorReply: result.actorReply,
      stateBefore: state.notes, // permet la reprise (revenir avant ce tour)
      stateAfter: result.newState.notes,
      models: result.models,
      createdAt: new Date().toISOString(),
    };
    await repo.appendTurn(sceneId, snapshot);
    await repo.saveState(sceneId, result.newState);

    const playerLabel = meta.playerName?.trim() || "Joueur";
    await repo.appendTranscript(sceneId, formatTurnBlock(snapshot, playerLabel, invariants.name));

    return {
      turnIndex: snapshot.index,
      kind: mode,
      actorReply: result.actorReply,
      directorNote: result.directorNote, // révélable pour le réglage
      state: result.newState.notes,
      models: result.models,
    };
  }

  // — LE TOUR : directeur → acteur (coup du joueur) —
  const turnBody = z.object({
    playerInput: z.string().trim().min(1),
    characterId: z.string().trim().min(1).optional(),
  });

  router.post("/scenes/:id/turn", async (req, res, next) => {
    try {
      const { playerInput, characterId } = turnBody.parse(req.body);
      res.json(await executeAndPersist(req.params.id, characterId, "play", playerInput));
    } catch (e) {
      next(e);
    }
  });

  const charOnlyBody = z.object({ characterId: z.string().trim().min(1).optional() }).optional();

  // — OUVERTURE : le personnage entre dans la scène de lui-même (aucun coup du joueur) —
  router.post("/scenes/:id/open", async (req, res, next) => {
    try {
      const body = charOnlyBody.parse(req.body) ?? {};
      res.json(await executeAndPersist(req.params.id, body.characterId, "open"));
    } catch (e) {
      next(e);
    }
  });

  // — POV gardé d'après-coup : ce que la scène a laissé au personnage, une fois le joueur parti.
  //   Sous-texte préservé ; jamais réinjecté dans la voix de scène du personnage. —
  router.post("/scenes/:id/pov", async (req, res, next) => {
    try {
      const body = charOnlyBody.parse(req.body) ?? {};
      res.json(await executeAndPersist(req.params.id, body.characterId, "aftermath"));
    } catch (e) {
      next(e);
    }
  });

  // — REPRISE : rejouer un tour. On revient AVANT ce tour (état restauré, tours suivants supprimés,
  //   transcript reconstruit), puis on le rejoue — même coup, ou édité. Outil de réglage. —
  const replayBody = z
    .object({
      fromIndex: z.number().int().positive().optional(),
      playerInput: z.string().trim().optional(),
    })
    .optional();

  router.post("/scenes/:id/replay", async (req, res, next) => {
    try {
      const sceneId = req.params.id;
      const body = replayBody.parse(req.body) ?? {};
      const turns = await repo.listTurns(sceneId);
      if (turns.length === 0) throw new HttpError(400, "Aucun tour à rejouer.");
      const fromIndex = body.fromIndex ?? turns.length; // défaut : le dernier tour
      const target = turns.find((t) => t.index === fromIndex);
      if (!target) throw new HttpError(404, "Tour introuvable.");

      // Restaurer l'état mobile à AVANT ce tour.
      const prev = turns.find((t) => t.index === fromIndex - 1);
      const before =
        target.stateBefore ??
        prev?.stateAfter ??
        (await repo.loadState(sceneId, target.characterId)).notes;
      await repo.saveState(sceneId, { characterId: target.characterId, notes: before });

      await repo.deleteTurnsFrom(sceneId, fromIndex);
      await repo.rebuildTranscript(sceneId);

      const kind: TurnMode = target.kind ?? "play";
      const input =
        body.playerInput?.trim() || (kind === "play" ? target.playerInput : undefined);
      res.json(await executeAndPersist(sceneId, target.characterId, kind, input));
    } catch (e) {
      next(e);
    }
  });

  return router;
}

/** Reconstruit l'historique récent à partir des derniers tours figés. */
function buildRecentHistory(turns: TurnSnapshot[], characterId: string): DialogueLine[] {
  const recent = turns.slice(-HISTORY_WINDOW);
  const lines: DialogueLine[] = [];
  for (const t of recent) {
    if (t.playerInput.trim()) {
      // text = brut (vu du directeur) ; perceivedText = ce que le perso a perçu (vu de l'acteur).
      lines.push({ speaker: "player", text: t.playerInput, perceivedText: t.perceived });
    }
    lines.push({ speaker: "character", characterId, text: t.actorReply });
  }
  return lines;
}
