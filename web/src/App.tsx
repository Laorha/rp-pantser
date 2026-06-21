import { useEffect, useRef, useState } from "react";
import {
  api,
  type CharacterRef,
  type SceneFull,
  type SceneMeta,
  type SceneRole,
  type TurnSnapshot,
} from "./api.js";

const ROLE_LABELS: Record<SceneRole, string> = {
  principal: "Principal",
  secondaire: "Secondaire",
  antagoniste: "Antagoniste",
  allie: "Allié / mentor",
  tertiaire: "Figure tertiaire",
};

export function App() {
  const [characters, setCharacters] = useState<CharacterRef[]>([]);
  const [scenes, setScenes] = useState<SceneMeta[]>([]);
  const [scene, setScene] = useState<SceneFull | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshLobby() {
    try {
      const [chars, scs] = await Promise.all([api.listCharacters(), api.listScenes()]);
      setCharacters(chars);
      setScenes(scs);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  useEffect(() => {
    void refreshLobby();
  }, []);

  async function openScene(id: string) {
    setError(null);
    try {
      setScene(await api.loadScene(id));
    } catch (e) {
      setError(errMsg(e));
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Moteur RP</h1>
        {scene && (
          <button className="link" onClick={() => setScene(null)}>
            ← scènes
          </button>
        )}
      </header>

      {error && <div className="error">⚠️ {error}</div>}

      {!scene ? (
        <Lobby
          characters={characters}
          scenes={scenes}
          onOpen={openScene}
          onRefresh={refreshLobby}
          onError={setError}
        />
      ) : (
        <SceneView
          scene={scene}
          characters={characters}
          setScene={setScene}
          onError={setError}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Lobby --- */

function Lobby(props: {
  characters: CharacterRef[];
  scenes: SceneMeta[];
  onOpen: (id: string) => void;
  onRefresh: () => void;
  onError: (m: string) => void;
}) {
  const { characters, scenes, onOpen, onRefresh, onError } = props;
  const [editing, setEditing] = useState<{ id?: string } | null>(null);

  return (
    <div className="lobby">
      <section className="card">
        <div className="card-head">
          <h2>Personnages</h2>
          <button onClick={() => setEditing({})}>Nouveau personnage</button>
        </div>
        {characters.length === 0 ? (
          <p className="muted">Aucun personnage. Crée-en un (passé, personnalité, préférences…).</p>
        ) : (
          <ul className="scene-list">
            {characters.map((c) => (
              <li key={c.id}>
                <span>{c.name}</span>
                <button className="link" onClick={() => setEditing({ id: c.id })}>
                  modifier
                </button>
              </li>
            ))}
          </ul>
        )}
        {editing && (
          <CharacterEditor
            id={editing.id}
            onDone={() => {
              setEditing(null);
              onRefresh();
            }}
            onCancel={() => setEditing(null)}
            onError={onError}
          />
        )}
      </section>

      <NewSceneForm
        characters={characters}
        onCreated={(id) => {
          onRefresh();
          onOpen(id);
        }}
        onError={onError}
      />

      <section className="card">
        <h2>Scènes existantes</h2>
        {scenes.length === 0 ? (
          <p className="muted">Aucune scène pour l'instant.</p>
        ) : (
          <ul className="scene-list">
            {scenes.map((s) => (
              <li key={s.id}>
                <button className="link" onClick={() => onOpen(s.id)}>
                  {s.title}
                </button>
                <span className="muted">
                  {s.status === "crystallized" ? " · terminée" : ""} ·{" "}
                  {new Date(s.createdAt).toLocaleString("fr-FR")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function CharacterEditor(props: {
  id?: string;
  onDone: () => void;
  onCancel: () => void;
  onError: (m: string) => void;
}) {
  const { id, onDone, onCancel, onError } = props;
  const [name, setName] = useState("");
  const [conscient, setConscient] = useState("");
  const [background, setBackground] = useState("");
  const [inconscient, setInconscient] = useState("");
  const [loveInterest, setLoveInterest] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (id) {
      api
        .getCharacter(id)
        .then((c) => {
          setName(c.name);
          setConscient(c.conscient);
          setBackground(c.background);
          setInconscient(c.inconscient);
          setLoveInterest(c.loveInterest);
        })
        .catch((e) => onError(errMsg(e)));
    }
  }, [id, onError]);

  const CONSCIENT_PH = `Ce que le personnage SAIT de lui-même et performe (vu par l'acteur).

Personnalité : …
Préférences / goûts / dégoûts : …
Grain de parole (comment il parle) : …
Réflexes d'esquive (ce qu'il fait quand on approche trop près) : …
Ce qu'il croit vouloir : …
Désir / ce qui le pousse vers l'autre : ce qui le happe, et COMMENT sa pulsion s'exprime dans son
  registre (contrôle, emprise, fascination, jeu…).`;

  const INCONSCIENT_PH = `Ce qui agit sous la surface, qu'il NE se dit PAS (directeur seul, jamais l'acteur).

Blessure & peur réelles : …
Failles — ce qui l'atteint vraiment, et COMMENT (conditions) : …
Souvenirs/traumas enfouis (qui peuvent affleurer… ou jamais) : …`;

  async function save() {
    if (!name.trim() || !conscient.trim() || busy) return;
    setBusy(true);
    try {
      let charId = id;
      if (charId) {
        await api.updateCharacter(charId, name.trim(), conscient, inconscient, loveInterest);
      } else {
        const created = await api.createCharacter(name.trim(), conscient, inconscient, loveInterest);
        charId = created.id;
      }
      await api.saveBackground(charId, background);
      onDone();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="editor">
      <label>
        Nom
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Élias" />
      </label>
      <label>
        Conscient <span className="muted small">(gelé — ce qu'il sait de lui ; vu par l'acteur)</span>
        <textarea
          value={conscient}
          onChange={(e) => setConscient(e.target.value)}
          placeholder={CONSCIENT_PH}
          rows={11}
        />
      </label>
      <label>
        Background <span className="muted small">(mutable — vécu/lore ; le directeur l'enrichira)</span>
        <textarea
          value={background}
          onChange={(e) => setBackground(e.target.value)}
          placeholder="Passé, faits établis, lore du perso. S'accumule au fil des scènes."
          rows={5}
        />
      </label>
      <label>
        Inconscient <span className="muted small">(gelé — directeur seul, jamais l'acteur)</span>
        <textarea
          value={inconscient}
          onChange={(e) => setInconscient(e.target.value)}
          placeholder={INCONSCIENT_PH}
          rows={8}
        />
      </label>
      <p className="muted small">
        L'inconscient est l'unique voie d'ouverture : le lien n'avance que si le joueur touche ces
        failles, lentement, gagné. L'acteur ne le voit jamais (il ne se connaît pas lui-même).
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={loveInterest}
          onChange={(e) => setLoveInterest(e.target.checked)}
        />
        Love interest possible (le désir romantique envers le joueur est sur la table pour ce perso)
      </label>
      <div className="row">
        <button onClick={save} disabled={busy || !name.trim() || !conscient.trim()}>
          {busy ? "…" : "Enregistrer"}
        </button>
        <button className="link" onClick={onCancel}>
          annuler
        </button>
      </div>
    </div>
  );
}

function NewSceneForm(props: {
  characters: CharacterRef[];
  onCreated: (id: string) => void;
  onError: (m: string) => void;
}) {
  const { characters, onCreated, onError } = props;
  const [title, setTitle] = useState("");
  const [frame, setFrame] = useState("");
  const [hidden, setHidden] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [genrePrimary, setGenrePrimary] = useState("");
  const [genreSecondary, setGenreSecondary] = useState("");
  const [charId, setCharId] = useState("");
  const [role, setRole] = useState<SceneRole>("principal");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!charId && characters[0]) setCharId(characters[0].id);
  }, [characters, charId]);

  async function create() {
    if (!title.trim() || !charId || busy) return;
    setBusy(true);
    try {
      const meta = await api.createScene({
        title: title.trim(),
        participantIds: [charId],
        role,
        playerName: playerName.trim() || undefined,
        frame: frame.trim() || undefined,
        hidden: hidden.trim() || undefined,
        genrePrimary: genrePrimary.trim() || undefined,
        genreSecondary: genreSecondary.trim() || undefined,
      });
      onCreated(meta.id);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Nouvelle scène</h2>
      {characters.length === 0 ? (
        <p className="muted">Crée d'abord un personnage ci-dessus.</p>
      ) : (
        <div className="form">
          <label>
            Titre
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ex. Première confrontation"
            />
          </label>
          <label>
            Cadre <span className="muted small">(situation COMMUNE — ce que les deux savent)</span>
            <textarea
              value={frame}
              onChange={(e) => setFrame(e.target.value)}
              placeholder="ex. Un vernissage bondé dans une galerie d'art."
              rows={3}
            />
          </label>
          <label>
            Caché au personnage <span className="muted small">(directeur seul — ce que lui ignore)</span>
            <textarea
              value={hidden}
              onChange={(e) => setHidden(e.target.value)}
              placeholder="ex. Elle est journaliste, venue l'interviewer sans savoir que l'artiste, c'est lui."
              rows={2}
            />
          </label>
          <div className="row">
            <label>
              Ton personnage (nom)
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="ex. Sasha"
              />
            </label>
            <label>
              Personnage joué par l'IA
              <select value={charId} onChange={(e) => setCharId(e.target.value)}>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Rôle du personnage dans la scène
            <select value={role} onChange={(e) => setRole(e.target.value as SceneRole)}>
              {(Object.keys(ROLE_LABELS) as SceneRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <label>
              Genre principal
              <input
                value={genrePrimary}
                onChange={(e) => setGenrePrimary(e.target.value)}
                placeholder="ex. drame intime"
              />
            </label>
            <label>
              Genre secondaire
              <input
                value={genreSecondary}
                onChange={(e) => setGenreSecondary(e.target.value)}
                placeholder="ex. tension romantique"
              />
            </label>
          </div>
          <button onClick={create} disabled={busy || !title.trim()}>
            {busy ? "…" : "Ouvrir la scène"}
          </button>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- SceneView --- */

function SceneView(props: {
  scene: SceneFull;
  characters: CharacterRef[];
  setScene: (s: SceneFull | null) => void;
  onError: (m: string) => void;
}) {
  const { scene, characters, setScene, onError } = props;
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCarnet, setShowCarnet] = useState(false);
  const [stateOpen, setStateOpen] = useState(true);
  const [cryst, setCryst] = useState<{ characterId: string; notes: string }[] | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const playerLabel = scene.meta.playerName?.trim() || "Moi";
  const activeId = scene.meta.participantIds[0] ?? "";
  const activeName = characters.find((c) => c.id === activeId)?.name ?? activeId;
  const lastTurn: TurnSnapshot | undefined = scene.turns[scene.turns.length - 1];
  const currentState =
    lastTurn?.stateAfter ??
    scene.states.find((s) => s.characterId === activeId)?.notes ??
    "(état initial)";
  const ended = scene.meta.status === "crystallized";

  // Auto-défilement : montrer le bas du dernier message à chaque nouveau tour.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [scene.turns.length]);

  async function reload() {
    setScene(await api.loadScene(scene.meta.id));
  }

  async function play() {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    onError("");
    try {
      await api.playTurn(scene.meta.id, text, activeId);
      await reload();
      setInput("");
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function openByCharacter() {
    if (busy) return;
    setBusy(true);
    onError("");
    try {
      await api.openScene(scene.meta.id, activeId);
      await reload();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function requestPov() {
    if (busy) return;
    setBusy(true);
    onError("");
    try {
      await api.requestPov(scene.meta.id, activeId);
      await reload();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function replay(fromIndex: number) {
    if (busy) return;
    setBusy(true);
    onError("");
    try {
      await api.replayTurn(scene.meta.id, fromIndex);
      await reload();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  // Fin de scène → cristallisation : on consolide l'état (reporté aux scènes suivantes) et on
  // l'affiche pour ajustement manuel avant de fermer.
  async function endScene() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.endScene(scene.meta.id);
      setCryst(res.crystallized.map((s) => ({ characterId: s.characterId, notes: s.notes })));
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveCrystallized(characterId: string, notes: string) {
    setBusy(true);
    try {
      await api.saveCrystallized(scene.meta.id, characterId, notes);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scene">
      <div className="dialogue">
        <h2>{scene.meta.title}</h2>
        {scene.meta.frame && <p className="frame">{scene.meta.frame}</p>}
        {(scene.meta.genrePrimary || scene.meta.genreSecondary || scene.meta.role) && (
          <p className="muted small">
            {[
              scene.meta.role ? ROLE_LABELS[scene.meta.role] : null,
              scene.meta.genrePrimary,
              scene.meta.genreSecondary,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        <div className="thread">
          {scene.turns.length === 0 && (
            <div className="empty">
              <p className="muted">
                La scène est vide. Écris le premier coup ci-dessous, ou laisse le personnage ouvrir.
              </p>
              <button onClick={openByCharacter} disabled={busy}>
                {busy ? "…" : `Laisser ${activeName} ouvrir la scène`}
              </button>
            </div>
          )}
          {scene.turns.map((t) => {
            const name = characters.find((c) => c.id === t.characterId)?.name ?? t.characterId;
            const replayLink = !ended && (
              <button className="link tiny" onClick={() => replay(t.index)} disabled={busy}>
                ↻ rejouer ce tour
              </button>
            );
            if (t.kind === "aftermath") {
              return (
                <div key={t.index} className="exchange">
                  <div className="pov">
                    <span className="who">POV — {name}, après ton départ</span>
                    <p>{t.actorReply}</p>
                  </div>
                  {replayLink}
                </div>
              );
            }
            return (
              <div key={t.index} className="exchange">
                {t.playerInput.trim() && (
                  <p className="player">
                    <span className="who">{playerLabel}</span>
                    {t.playerInput}
                  </p>
                )}
                <p className="character">
                  <span className="who">{name}</span>
                  {t.actorReply}
                </p>
                {replayLink}
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {cryst ? (
          <CrystallizationEditor
            cryst={cryst}
            characters={characters}
            busy={busy}
            onSave={saveCrystallized}
            onClose={() => setScene(null)}
          />
        ) : !ended ? (
          <div className="composer">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void play();
              }}
              placeholder="Ton coup… (Ctrl/Cmd+Entrée pour jouer)"
              rows={3}
            />
            <button onClick={play} disabled={busy || !input.trim()}>
              {busy ? "Le directeur réfléchit…" : "Jouer le tour"}
            </button>
          </div>
        ) : (
          <p className="muted">Scène terminée.</p>
        )}
      </div>

      <aside className="reglage">
        <h3>Réglage</h3>

        <section>
          <div className="card-head">
            <h4>État mobile</h4>
            <button className="link" onClick={() => setStateOpen((v) => !v)}>
              {stateOpen ? "réduire" : "étendre"}
            </button>
          </div>
          {stateOpen && <pre className="notes">{currentState}</pre>}
        </section>

        <button className="link" onClick={() => setShowCarnet((v) => !v)}>
          {showCarnet ? "Masquer" : "Révéler"} le carnet du directeur
        </button>
        {showCarnet && lastTurn && (
          <section className="carnet">
            <h4>Dernier diagnostic</h4>
            <pre className="notes">{lastTurn.directorNote.diagnosis}</pre>
            <h4>Consigne passée à l'acteur</h4>
            <pre className="notes">{lastTurn.directorNote.instruction}</pre>
            <p className="muted small">
              Modèles — directeur : {lastTurn.models.director} · acteur : {lastTurn.models.actor}
            </p>
          </section>
        )}
        {showCarnet && !lastTurn && <p className="muted small">Aucun tour encore joué.</p>}

        {scene.turns.length > 0 && (
          <button className="pov-btn" onClick={requestPov} disabled={busy}>
            {busy ? "…" : `POV de ${activeName} (après ton départ)`}
          </button>
        )}

        {!ended && (
          <button className="end" onClick={endScene} disabled={busy}>
            Terminer la scène
          </button>
        )}
      </aside>
    </div>
  );
}

function CrystallizationEditor(props: {
  cryst: { characterId: string; notes: string }[];
  characters: CharacterRef[];
  busy: boolean;
  onSave: (characterId: string, notes: string) => void;
  onClose: () => void;
}) {
  const { cryst, characters, busy, onSave, onClose } = props;
  const [drafts, setDrafts] = useState<Record<string, string>>(
    Object.fromEntries(cryst.map((c) => [c.characterId, c.notes])),
  );

  return (
    <div className="cryst">
      <h3>Cristallisation — fin de scène</h3>
      <p className="muted small">
        L'état consolidé ci-dessous est <strong>reporté</strong> sur les prochaines scènes avec ce
        personnage (c'est ce qui fait accumuler le lien). Ajuste-le si besoin, puis ferme.
      </p>
      {cryst.map((c) => {
        const name = characters.find((ch) => ch.id === c.characterId)?.name ?? c.characterId;
        return (
          <div key={c.characterId} className="cryst-one">
            <div className="card-head">
              <h4>{name}</h4>
              <button
                className="link"
                onClick={() => onSave(c.characterId, drafts[c.characterId] ?? c.notes)}
                disabled={busy}
              >
                enregistrer l'ajustement
              </button>
            </div>
            <textarea
              value={drafts[c.characterId] ?? c.notes}
              onChange={(e) => setDrafts((d) => ({ ...d, [c.characterId]: e.target.value }))}
              rows={10}
            />
          </div>
        );
      })}
      <button className="end" onClick={onClose} disabled={busy}>
        Fermer la scène
      </button>
    </div>
  );
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
