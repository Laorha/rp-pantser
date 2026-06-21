import { Router } from "express";
import { z } from "zod";
import type { FileRepository } from "../adapters/FileRepository.js";
import { HttpError } from "./scenes.js";

/**
 * Routes d'AUTHORING des fiches perso (invariants). Édition strictement HUMAINE, via l'UI.
 * Utilise l'adaptateur concret FileRepository (hors du port Repository) : le cœur ne peut pas
 * écrire d'invariants, mais toi, à travers l'interface, oui.
 */
export function createCharactersRouter(deps: { repo: FileRepository }): Router {
  const { repo } = deps;
  const router = Router();

  // Charger une fiche pour édition.
  router.get("/characters/:id", async (req, res, next) => {
    try {
      if (!(await repo.characterExists(req.params.id))) {
        throw new HttpError(404, "Personnage introuvable.");
      }
      res.json(await repo.getCharacterSheet(req.params.id));
    } catch (e) {
      next(e);
    }
  });

  const sheetBody = z.object({
    name: z.string().trim().min(1),
    conscient: z.string().trim().min(1),
    inconscient: z.string().trim().optional(),
    loveInterest: z.boolean().optional(),
  });

  // Créer un nouveau personnage (id dérivé du nom, rendu unique).
  router.post("/characters", async (req, res, next) => {
    try {
      const { name, conscient, inconscient, loveInterest } = sheetBody.parse(req.body);
      const id = await uniqueId(repo, slugify(name) || "perso");
      res
        .status(201)
        .json(await repo.saveCharacterSheet({ id, name, conscient, inconscient, loveInterest }));
    } catch (e) {
      next(e);
    }
  });

  // Mettre à jour un personnage existant (écrase la fiche — c'est toi qui édites).
  router.put("/characters/:id", async (req, res, next) => {
    try {
      const { name, conscient, inconscient, loveInterest } = sheetBody.parse(req.body);
      if (!(await repo.characterExists(req.params.id))) {
        throw new HttpError(404, "Personnage introuvable.");
      }
      res.json(
        await repo.saveCharacterSheet({
          id: req.params.id,
          name,
          conscient,
          inconscient,
          loveInterest,
        }),
      );
    } catch (e) {
      next(e);
    }
  });

  // Background (conscient MUTABLE) — édition humaine (le directeur l'écrira aussi via le chat).
  const bgBody = z.object({ notes: z.string() });
  router.put("/characters/:id/background", async (req, res, next) => {
    try {
      const { notes } = bgBody.parse(req.body);
      if (!(await repo.characterExists(req.params.id))) {
        throw new HttpError(404, "Personnage introuvable.");
      }
      await repo.saveBackground(req.params.id, notes);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  return router;
}

async function uniqueId(repo: FileRepository, base: string): Promise<string> {
  if (!(await repo.characterExists(base))) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}`;
    if (!(await repo.characterExists(candidate))) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
