# Moteur de roleplay géré par IA

Moteur d'écriture collaborative au tour par tour, en français. Pas un chatbot : un système bâti
*contre* l'aplatissement (apaiser, résoudre, faire monter la confiance trop vite). Deux appels au
modèle par tour — **directeur** (diagnostic froid) puis **acteur** (la voix) — pour empêcher les
personnages de capituler.

Phase actuelle : **local, pour une seule personne**. Le cœur (`packages/engine`) est isolé de
l'interface et de tout utilisateur, pour qu'une couche multi-utilisateurs se pose plus tard sans
réécriture.

## Architecture

- `packages/engine` — cœur **pur**, sans réseau ni fichiers. Modèle de données (invariants gelés /
  état mobile), ports (`ModelClient`, `Repository`, `TranscriptionService`), prompts, cycle de tour
  `runTurn()`.
- `packages/server` — serveur Express + adaptateurs (`AnthropicModelClient`, `FileRepository`).
  **C'est ici, et seulement ici, que vit la clé API.**
- `web` — UI locale (Vite + React).
- `data/` — sauvegardes locales (gitignoré).

## Démarrage

```bash
npm install
npm run dev                   # serveur (8787) + web (5173)
```

Ouvre **http://localhost:5173** (pas le fichier `index.html` directement — c'est une app Vite).

### Source des modèles

- **Abonnement (défaut)** : sans clé API, le moteur passe par le **Claude Agent SDK**, qui réutilise
  ta connexion Claude Code. **Aucune facturation au token** — ça consomme le quota de ton abonnement.
  Sur cette voie, directeur **et** acteur tournent sur **Opus 4.8** (Fable 5 n'y est pas accessible) ;
  sous forte charge, la plateforme peut servir Haiku — le carnet du directeur indique le modèle réel
  de chaque tour.
- **API (optionnel)** : mets `MODEL_PROVIDER=api` et `ANTHROPIC_API_KEY=…` dans un `.env`. Là,
  l'acteur tourne sur **Fable 5** (la voix), le directeur sur **Opus 4.8**, repli
  Fable → Opus → Sonnet → Haiku. Facturé au token ; Fable 5 exige la rétention de données 30 jours.

## Tests

```bash
npm test          # test unitaire du cœur (runTurn, sans réseau)
npm run typecheck # vérification de types des trois paquets
```

## Le personnage en deux couches

- **Invariants gelés** (`data/characters/<id>.md`) : réinjectés verbatim, jamais résumés, **éditables
  uniquement à la main**. La machine ne les touche jamais.
- **État mobile** (`data/scenes/<id>/state-<perso>.md`) : qualitatif, sans chiffre, **modifié
  uniquement par le directeur** au fil des tours.

## Reste à faire (phases suivantes)

2. Reprise (rejouer un tour depuis un snapshot) & cristallisation de fin de scène.
3. Pont RP → prose : brancher le skill de transcription (`TranscriptionService`).
4. Multi-personnages & qui-sait-quoi.
