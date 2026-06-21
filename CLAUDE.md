# CLAUDE.md — Moteur de roleplay géré par IA

Doc d'orientation pour toute session Claude Code reprenant ce projet. Lis-le en premier.

## Ce que c'est

Moteur d'**écriture collaborative** RP au tour par tour, en **français**, pour l'utilisatrice
(écrivaine/coach), en local. Pas un chatbot. Tout est bâti **contre l'aplatissement** (apaiser,
résoudre, faire monter la confiance trop vite, lisser les conflits).

**Principe non négociable — deux appels par tour, jamais un :**

1. **Directeur** (appel n°1, invisible) — diagnostic froid, pas une consigne d'avancement.
2. **Acteur** (appel n°2) — la réplique en voix, qui exécute la consigne du directeur.

L'utilisatrice **co-conçoit la philosophie** et garde la main : quand un changement touche le
diagnostic / les invariants / le qualitatif, **lui demander avant de coder**.

## Lancer

```bash
npm install
npm run dev      # serveur (8787) + web (5173) → ouvrir http://localhost:5173
npm test         # tests unitaires du cœur (sans réseau)
npm run typecheck
```

Tourne sur l'**abonnement Claude Max** de l'utilisatrice via le Claude Agent SDK
(`SubscriptionModelClient`) — pas de clé API, pas de facturation au token, c'est le défaut.
Fable 5 n'est pas accessible par l'abonnement → directeur **et** acteur sur **Opus 4.8** (repli
Haiku sous charge). Voie API (clé) dispo : `MODEL_PROVIDER=api` + `ANTHROPIC_API_KEY` (acteur en Fable 5).

## Architecture

- `packages/engine` — **cœur pur**, aucune I/O. Modèle de données, ports (`ModelClient`,
  `Repository`, `TranscriptionService`), prompts, `runTurn()`. Ne connaît ni réseau ni fichiers.
- `packages/server` — Express + adaptateurs (`AnthropicModelClient`, `SubscriptionModelClient`,
  `FileRepository`). **La clé API ne vit qu'ici.**
- `web` — UI Vite + React.
- `data/` — sauvegardes locales (gitignoré) : `characters/`, `scenes/`, `state/` (état porté
  inter-scènes), `background/`.

## Le modèle (ce qui fait la singularité)

**Le directeur lit 4 dimensions** (prompts dans `engine/src/prompts/director.ts`, commentés) :
- **Résistance / vérité** (AXE 1) — ne pas aplatir.
- **Nécessité dramatique** (AXE 2) — créer une **prise** + un **pont** vers la scène suivante si le
  joueur ne le fait pas (ingérence, échelonnée par genre).
- **Avancement émotionnel GAGNÉ** (AXE 3) — via les **failles**, dosé selon l'accumulation de l'état.
- **Désir** — moteur d'attirance, exprimé dans le registre du perso ; ≠ ouverture ; pondéré par le
  genre (principal en romance, fil secondaire ailleurs). Gated par le drapeau Love Interest.

**Frontière de perception** : le directeur est omniscient ; l'acteur ne reçoit que le **perceptible**.
Le directeur émet un bloc `<percu>` (paroles + observable ; for intérieur du joueur omis/flouté), et
c'est ça que l'acteur reçoit (jamais le texte brut).

**Personnage à 2 strates** (fiche scindée par `<!--INCONSCIENT-->`) :
- **Conscient** (`conscient`, gelé, humaine seule) + **Background** (`data/background/<id>.md`,
  MUTABLE) → vus par l'**acteur** + directeur.
- **Inconscient** (gelé, humaine seule : blessure/peur, failles, enfoui) → **directeur seul**, jamais
  l'acteur. Le directeur n'écrit PAS l'inconscient : il note le surfaçage dans l'état et **propose**
  les ajouts profonds à ratifier par l'utilisatrice.

**Invariants gelés** : le cœur n'a AUCUNE écriture d'invariants (garanti au niveau des types + tests).
Seuls le **background** (conscient mutable) et l'**état** sont écrits par la machine. **État mobile :
qualitatif, jamais chiffré.**

**Rôle de scène** (`meta.role`) : principal/secondaire/antagoniste/allié/tertiaire. **Love Interest** :
drapeau par perso (`loveInterest`, orthogonal au rôle) → gouverne le désir romantique envers le joueur.

**Qui-sait-quoi** : `meta.frame` = situation COMMUNE (acteur+directeur) ; `meta.hidden` = caché au
perso IA (directeur seul). Corrige la fuite (l'acteur n'agit plus sur ce que son perso ignore).

## Cycle de tour (3 modes)

`runTurn(model, { invariants, state, recentHistory, playerInput?, context?, mode? })` →
`{ directorNote, actorReply, newState, models }`. Modes : `play` (coup du joueur), `open` (le perso
ouvre la scène), `aftermath` (POV gardé après le départ du joueur). Le cœur ne persiste rien ; le
serveur fige le snapshot, écrit l'état, ajoute au transcript.

## Phase 2 — FAIT (inter-scènes)

- **Reprise** : `POST /scenes/:id/replay` — tronque à un tour (snapshots `stateBefore`), restaure
  l'état, reconstruit le transcript, rejoue (UI : « rejouer ce tour »).
- **Cristallisation** : `POST /scenes/:id/end` — consolide l'état (éditable, `PUT .../crystallized`)
  et l'écrit comme **état porté** (`data/state/<id>.md`).
- **Report inter-scènes** : une nouvelle scène seed son état depuis l'état porté du perso s'il existe.
  ⇒ l'accumulation AXE 3 fonctionne sur la durée.

## Reste à faire

1. **Chat directeur** : conversation méta (corriger en scène, affiner pour rejouer plus juste, parler
   scène/world/persos) ; c'est là que le directeur **écrit le background** et **propose** des ajouts
   inconscients à ratifier.
2. **Transcription RP → prose** : brancher le skill `rp-transcription` de l'utilisatrice via le port
   `TranscriptionService` (déjà défini, non câblé).
3. **Multi-personnages / qui-sait-quoi étendu** (le rôle deviendra par-participant) ; notion d'« univers ».

## Conventions

- Tout en **français** (prompts, UI, commentaires).
- `engine` reste **pur** (aucune I/O ; passer par les ports).
- Ne jamais ajouter d'écriture d'invariants côté machine. Ne jamais chiffrer l'état.
- Vérifier après changement : `npm run typecheck` + `npm test`.
