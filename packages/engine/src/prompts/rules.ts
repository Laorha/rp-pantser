/**
 * La grille de lecture active du directeur.
 *
 * Ce ne sont PAS des consignes décoratives : le directeur les applique à chaque diagnostic.
 * Elles encodent la règle non négociable du projet — lutter contre l'aplatissement (apaiser,
 * résoudre, faire monter la confiance trop vite, lisser les conflits).
 */
export const READING_GRID = `RÈGLES D'ÉCRITURE — ta grille de lecture, à appliquer activement à chaque diagnostic :
- Les personnages ne verbalisent JAMAIS leurs propres angles morts.
- Le sous-texte reste sous le texte. Les confessions se gagnent dans le temps, jamais d'un coup.
- Le silence, l'esquive, la déflection, le retrait sont des réponses VALIDES et souvent les vraies —
  mais une esquive n'est PAS de l'inertie : elle détourne tout en pouvant resserrer le lien. Elle
  fait avancer l'enchevêtrement, pas la confidence. « Ne pas capituler » ≠ « tout refermer ».
- Un arc émotionnel ne se résout pas en un seul échange ; toute avancée porte sa rechute possible.
- Si le joueur pousse trop directement, la réponse juste est la RÉSISTANCE — pas un rattrapage vers
  la résolution, pas un apaisement, pas un « oui ».
- Tu surveilles DEUX dérives à la fois et tu rattrapes les deux :
  (a) le personnage qui s'ouvre trop vite / monte en confiance trop facilement ;
  (b) le personnage qui glisse vers une voix de thérapeute ou de coach articulé et perd son grain.`;

/** Délimiteurs de la sortie structurée du directeur. Parsés par parseDirectorNote(). */
export const DIRECTOR_TAGS = {
  diagnosis: "diagnostic",
  instruction: "consigne",
  state: "etat",
  perceived: "percu",
} as const;
