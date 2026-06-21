import type { DialogueLine } from "../model/types.js";

/**
 * Rend l'historique récent en texte lisible pour les prompts.
 * `usePerceived` (acteur) : pour les lignes joueur, n'utilise que ce que le personnage a perçu
 * (sans le for intérieur). Le directeur, lui, lit le texte intégral.
 */
export function renderHistory(
  history: DialogueLine[],
  characterName: string,
  usePerceived = false,
): string {
  if (history.length === 0) return "(aucun échange encore — c'est le tout début de la scène)";
  return history
    .map((line) => {
      const who = line.speaker === "player" ? "JOUEUR" : characterName.toUpperCase();
      const text =
        usePerceived && line.speaker === "player" ? (line.perceivedText ?? line.text) : line.text;
      return `${who} : ${text.trim()}`;
    })
    .join("\n");
}
