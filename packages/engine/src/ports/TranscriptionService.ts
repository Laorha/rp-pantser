import type { DialogueLine, SceneMeta } from "../model/types.js";

/**
 * Port : pont RP → prose (phase 3). Branchera le skill de transcription servile de l'utilisatrice
 * comme une fonction « transcrire cette scène », pas un copier-coller manuel.
 * Défini dès la phase 1 pour que la couture existe ; non câblé tant que le skill n'est pas fourni.
 */
export interface TranscriptionService {
  transcribe(input: { scene: SceneMeta; dialogue: DialogueLine[] }): Promise<string>;
}
