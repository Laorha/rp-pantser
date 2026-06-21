/**
 * Modèle de données — le personnage en DEUX couches, jamais confondues.
 *
 * 1. Invariants GELÉS : réinjectés verbatim, jamais résumés, jamais touchés par la machine.
 * 2. État MOBILE : qualitatif (texte libre, aucun chiffre), modifiable par le directeur uniquement.
 *
 * Le cœur ne fait AUCUNE I/O. Ces types sont de la donnée pure ; la persistance vit derrière
 * le port `Repository` (voir ports/).
 */

/**
 * Invariants gelés d'un personnage.
 * `raw` est le texte Markdown brut, réinjecté TEL QUEL dans chaque appel. Aucune fonction du
 * moteur ne le résume ni ne le réécrit. Il n'existe volontairement aucun type d'écriture des
 * invariants côté machine.
 */
export interface CharacterInvariants {
  /** Slug stable (= nom de fichier sans extension). */
  id: string;
  /** Nom d'affichage du personnage. */
  name: string;
  /**
   * Drapeau « love interest possible » — choisi par l'utilisatrice, par personnage. Gouverne si le
   * désir/la charge ROMANTIQUE envers le joueur est sur la table pour ce perso. Orthogonal au rôle.
   */
  loveInterest?: boolean;
  /**
   * CONSCIENT (gelé, éditable par l'humaine seule) : ce que le perso sait de lui-même et performe —
   * identité, personnalité, préférences, grain de parole, ce qu'il CROIT vouloir, son désir conscient.
   * Injecté dans les DEUX appels (acteur + directeur).
   */
  conscient: string;
  /**
   * BACKGROUND (conscient MUTABLE) : la lore / le vécu établi ou inventé en scène. Le directeur peut
   * l'écrire (via le chat) ; l'humaine aussi. Faits que le personnage connaît → vu par l'acteur.
   */
  background?: string;
  /**
   * INCONSCIENT (gelé, éditable par l'humaine seule) : ce qui agit sous la surface et qu'il ne se dit
   * pas — blessure et peur réelles, FAILLES (la voie gagnée vers l'ouverture), souvenirs enfouis.
   * RÉSERVÉ AU DIRECTEUR — jamais transmis à l'acteur (sinon il télégraphie ce qu'il ignore de lui).
   */
  inconscient?: string;
}

/**
 * État mobile d'un personnage dans une scène donnée.
 * Qualitatif et textuel : confiance, dernière fissure, pression de rechute, révélé/caché, fils
 * ouverts… Jamais de jauge chiffrée. C'est la SEULE chose que le directeur a le droit de modifier.
 */
export interface CharacterState {
  characterId: string;
  /** Notes qualitatives (Markdown). Réécrites intégralement par le directeur à chaque tour. */
  notes: string;
}

/**
 * Nature d'un tour :
 *   - "play"      : coup du joueur → réponse du personnage.
 *   - "open"      : ouverture de scène par le personnage (aucun coup du joueur).
 *   - "aftermath" : POV gardé du personnage après le départ du joueur (backstage).
 */
export type TurnMode = "play" | "open" | "aftermath";

/** Une ligne de dialogue dans l'historique récent passé aux deux appels. */
export interface DialogueLine {
  /**
   * `player`    = le personnage incarné par l'utilisatrice (le système ne le joue JAMAIS).
   * `character` = un personnage joué par l'acteur.
   */
  speaker: "player" | "character";
  /** Renseigné pour `character`. */
  characterId?: string;
  /** Le texte intégral (vu du directeur, omniscient). Pour le joueur : paroles + observable + for intérieur. */
  text: string;
  /**
   * Pour une ligne `player` : ce que le PERSONNAGE a réellement perçu (paroles + observable, sans le
   * for intérieur). C'est cette version qui est donnée à l'acteur ; le directeur, lui, lit `text`.
   */
  perceivedText?: string;
}

/**
 * Le carnet du directeur pour un tour. Invisible au jeu ; révélable pour le réglage.
 * C'est un DIAGNOSTIC, pas une consigne d'avancement.
 */
export interface DirectorNote {
  /** Lecture psychologique interne : quelle est la réponse vraie, recul/silence/esquive compris. */
  diagnosis: string;
  /** Consigne froide passée à l'acteur (l'acteur ne voit que ça du raisonnement). */
  instruction: string;
  /** Nouvel état mobile qualitatif, réécrit intégralement (texte, aucun chiffre). */
  updatedState: string;
  /**
   * Le « perçu » : ce que le personnage capte du tour du joueur (paroles + observable, for intérieur
   * omis ou rendu en tell flou). C'est cette version qui est transmise à l'acteur. Vide si pas de
   * coup du joueur (ouverture / après-coup).
   */
  perceived?: string;
}

/** Snapshot figé d'un tour — base de la reprise et de la sauvegarde par tour. */
export interface TurnSnapshot {
  /** 1-based. */
  index: number;
  characterId: string;
  /** Nature du tour (jeu / ouverture / POV d'après-coup). */
  kind?: TurnMode;
  /** Texte brut du joueur (affiché dans le transcript, vu du directeur). */
  playerInput: string;
  /** Ce que le personnage a perçu de ce coup (donné à l'acteur ; for intérieur retiré). */
  perceived?: string;
  /** Le carnet du directeur, FIGÉ tel quel. */
  directorNote: DirectorNote;
  /** La réplique de l'acteur, en voix. */
  actorReply: string;
  /** État mobile AVANT ce tour (permet la reprise : on y revient pour rejouer). */
  stateBefore?: string;
  /** État mobile après application du carnet de ce tour. */
  stateAfter: string;
  /** Modèles réellement utilisés (après repli éventuel). */
  models: { director: string; actor: string };
  /** ISO 8601, fourni par l'appelant (le cœur n'accède pas à l'horloge). */
  createdAt: string;
}

export type SceneStatus = "open" | "crystallized";

/**
 * Rôle du personnage (joué par l'IA) dans la scène. Le LOVE INTEREST n'en est PAS un : c'est un
 * drapeau orthogonal au niveau du personnage (voir CharacterInvariants.loveInterest).
 */
export type SceneRole = "principal" | "secondaire" | "antagoniste" | "allie" | "tertiaire";

export interface SceneMeta {
  id: string;
  title: string;
  /** Participants joués par l'acteur. Phase 1 : un seul. */
  participantIds: string[];
  /** Rôle du personnage IA dans cette scène (phase 1 : un seul perso → un rôle). */
  role?: SceneRole;
  /** Nom du personnage incarné par l'utilisatrice (jamais joué par le système). */
  playerName?: string;
  /** Le cadre de la scène : situation COMMUNE, connue des deux personnages. Vu par l'acteur. */
  frame?: string;
  /**
   * Ce qui est CACHÉ au personnage IA (le joueur/la situation le savent, lui non — ex. « elle est
   * journaliste venue l'interviewer »). RÉSERVÉ AU DIRECTEUR. Jamais transmis à l'acteur.
   */
  hidden?: string;
  /** Tonalité littéraire (optionnelle ; peut aussi être implicite dans le cadre). */
  genrePrimary?: string;
  genreSecondary?: string;
  status: SceneStatus;
  createdAt: string;
}

/**
 * Contexte de scène injecté dans les deux appels : cadre, tonalité, nom du joueur, rôle, LI.
 * C'est du décor narratif, pas une dérogation aux règles anti-aplatissement.
 */
export interface SceneContext {
  frame?: string;
  /** Caché au perso IA (directeur seul). Jamais donné à l'acteur. */
  hidden?: string;
  genrePrimary?: string;
  genreSecondary?: string;
  playerName?: string;
  role?: SceneRole;
  /** Ce perso est-il un love interest possible pour le joueur ? Gouverne le désir romantique. */
  loveInterest?: boolean;
}
