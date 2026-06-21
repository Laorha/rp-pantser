import { z } from "zod";
import type { DirectorNote } from "../model/types.js";
import { DIRECTOR_TAGS } from "../prompts/rules.js";

const DirectorNoteSchema = z.object({
  diagnosis: z.string().trim().min(1, "diagnostic vide"),
  instruction: z.string().trim().min(1, "consigne vide"),
  updatedState: z.string().trim().min(1, "état vide"),
});

function extractTag(text: string, tag: string): string | null {
  // Bloc <tag> ... </tag>, insensible à la casse, multi-ligne.
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i");
  const m = text.match(re);
  return m && m[1] !== undefined ? m[1].trim() : null;
}

/**
 * Parse la sortie balisée du directeur en un DirectorNote validé.
 * Lève une erreur claire si un bloc manque — on préfère échouer franchement plutôt que de laisser
 * passer une consigne vide qui ferait relisser l'acteur.
 */
export function parseDirectorNote(raw: string): DirectorNote {
  const diagnosis = extractTag(raw, DIRECTOR_TAGS.diagnosis);
  const instruction = extractTag(raw, DIRECTOR_TAGS.instruction);
  const updatedState = extractTag(raw, DIRECTOR_TAGS.state);
  // Le « perçu » est optionnel (vide en ouverture / après-coup).
  const perceived = extractTag(raw, DIRECTOR_TAGS.perceived);

  const missing: string[] = [];
  if (diagnosis === null) missing.push(`<${DIRECTOR_TAGS.diagnosis}>`);
  if (instruction === null) missing.push(`<${DIRECTOR_TAGS.instruction}>`);
  if (updatedState === null) missing.push(`<${DIRECTOR_TAGS.state}>`);
  if (missing.length > 0) {
    throw new Error(
      `Sortie du directeur mal formée : bloc(s) manquant(s) ${missing.join(", ")}.\nReçu :\n${raw}`,
    );
  }

  const note = DirectorNoteSchema.parse({ diagnosis, instruction, updatedState });
  return perceived ? { ...note, perceived } : note;
}
