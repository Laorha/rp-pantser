import { describe, it, expect } from "vitest";
import { runTurn } from "./runTurn.js";
import type { CharacterInvariants, CharacterState } from "../model/types.js";
import type { ModelClient, ModelRequest, ModelResponse } from "../ports/ModelClient.js";
import { DIRECTOR_TAGS } from "../prompts/rules.js";
import { buildDirectorSystem } from "../prompts/director.js";
import { buildActorSystem } from "../prompts/actor.js";

/** ModelClient factice : deux réponses scriptées, et il enregistre tout ce qu'il reçoit. */
function scriptedClient(scripts: { director: string; actor: string }) {
  const calls: ModelRequest[] = [];
  const client: ModelClient = {
    async complete(req: ModelRequest): Promise<ModelResponse> {
      calls.push(req);
      const text = req.role === "director" ? scripts.director : scripts.actor;
      return { text, modelUsed: req.role === "director" ? "fake-opus" : "fake-fable" };
    },
  };
  return { client, calls };
}

const invariants: CharacterInvariants = {
  id: "test",
  name: "Test",
  conscient: "Grain sec. Esquive par l'ironie.",
};

const state: CharacterState = {
  characterId: "test",
  notes: "— Confiance : embryonnaire.",
};

const directorOutput = `<${DIRECTOR_TAGS.diagnosis}>
Le joueur pousse trop directement sur la blessure. La réponse vraie est la fermeture.
</${DIRECTOR_TAGS.diagnosis}>
<${DIRECTOR_TAGS.instruction}>
Ferme-toi. Dévie par l'ironie. Ne nomme rien.
</${DIRECTOR_TAGS.instruction}>
<${DIRECTOR_TAGS.state}>
— Confiance : en recul net.
— Pression de rechute : haute.
</${DIRECTOR_TAGS.state}>`;

describe("runTurn — cycle à deux appels", () => {
  it("appelle le directeur PUIS l'acteur, dans cet ordre", async () => {
    const { client, calls } = scriptedClient({ director: directorOutput, actor: "Tch. Bien sûr." });
    await runTurn(client, { invariants, state, recentHistory: [], playerInput: "Tu as peur, avoue." });

    expect(calls.map((c) => c.role)).toEqual(["director", "actor"]);
  });

  it("fige le carnet du directeur et applique le delta d'état (qualitatif)", async () => {
    const { client } = scriptedClient({ director: directorOutput, actor: "Tch. Bien sûr." });
    const res = await runTurn(client, {
      invariants,
      state,
      recentHistory: [],
      playerInput: "Tu as peur, avoue.",
    });

    expect(res.directorNote.instruction).toContain("Ferme-toi");
    expect(res.newState.notes).toContain("en recul net");
    expect(res.newState.notes).not.toMatch(/\d+\s*\/\s*\d+/); // aucune jauge chiffrée
    expect(res.actorReply).toBe("Tch. Bien sûr.");
    expect(res.models).toEqual({ director: "fake-opus", actor: "fake-fable" });
  });

  it("réinjecte les invariants VERBATIM dans les deux appels et ne les modifie jamais", async () => {
    const frozen = { ...invariants };
    const { client, calls } = scriptedClient({ director: directorOutput, actor: "…" });
    await runTurn(client, { invariants, state, recentHistory: [], playerInput: "x" });

    for (const call of calls) {
      expect(call.system).toContain(invariants.conscient); // conscient présent tel quel
    }
    expect(invariants).toEqual(frozen); // l'objet invariants n'a pas bougé
  });

  it("l'acteur ne reçoit que la consigne, jamais le diagnostic", async () => {
    const { client, calls } = scriptedClient({ director: directorOutput, actor: "…" });
    await runTurn(client, { invariants, state, recentHistory: [], playerInput: "x" });

    const actorCall = calls.find((c) => c.role === "actor")!;
    expect(actorCall.system).toContain("Ferme-toi"); // la consigne
    expect(actorCall.system).not.toContain("pousse trop directement"); // pas le diagnostic
  });

  it("lève une erreur si la sortie du directeur est mal formée", async () => {
    const { client } = scriptedClient({ director: "pas de balises ici", actor: "…" });
    await expect(
      runTurn(client, { invariants, state, recentHistory: [], playerInput: "x" }),
    ).rejects.toThrow(/mal formée/);
  });
});

describe("frontière de perception — l'acteur ne reçoit que le perçu", () => {
  const directorWithPercu = `<${DIRECTOR_TAGS.diagnosis}>Elle se reprend intérieurement, je le note.</${DIRECTOR_TAGS.diagnosis}>
<${DIRECTOR_TAGS.instruction}>Réponds en flic, sec.</${DIRECTOR_TAGS.instruction}>
<${DIRECTOR_TAGS.state}>— Confiance : nulle.</${DIRECTOR_TAGS.state}>
<${DIRECTOR_TAGS.perceived}>Elle lit le rapport, dos tourné. « Il l'a gardée morte un temps ? » Le ton retombe.</${DIRECTOR_TAGS.perceived}>`;

  it("l'acteur reçoit le perçu, pas le for intérieur brut du joueur", async () => {
    const { client, calls } = scriptedClient({ director: directorWithPercu, actor: "…" });
    await runTurn(client, {
      invariants,
      state,
      recentHistory: [],
      playerInput: "« Il l'a gardée morte un temps ? » Un taré. Je me reprends, ne pas conclure trop vite.",
    });
    const actorCall = calls.find((c) => c.role === "actor")!;
    const actorUser = actorCall.messages.map((m) => m.content).join("\n");
    expect(actorUser).toContain("Le ton retombe"); // le perçu
    expect(actorUser).not.toContain("Un taré"); // for intérieur, jamais transmis
    expect(actorUser).not.toContain("ne pas conclure trop vite"); // résolution interne, jamais transmise
  });

  it("le directeur, lui, voit le texte brut intégral", async () => {
    const { client, calls } = scriptedClient({ director: directorWithPercu, actor: "…" });
    await runTurn(client, {
      invariants,
      state,
      recentHistory: [],
      playerInput: "« ... » Un taré. Je me reprends.",
    });
    const dirCall = calls.find((c) => c.role === "director")!;
    expect(dirCall.messages.map((m) => m.content).join("\n")).toContain("Un taré");
  });
});

describe("inconscient — réservé au directeur, jamais à l'acteur", () => {
  const withInconscient: CharacterInvariants = {
    ...invariants,
    background: "BACKGROUND_PUBLIC : peintre, expose depuis peu.",
    inconscient: "SECRET_INCONSCIENT_XYZ : blessure d'abandon ; cède si on reste sans rien demander.",
  };

  it("le directeur voit l'inconscient", () => {
    expect(buildDirectorSystem(withInconscient)).toContain("SECRET_INCONSCIENT_XYZ");
  });

  it("l'acteur ne voit JAMAIS l'inconscient", () => {
    expect(buildActorSystem(withInconscient, "une consigne froide")).not.toContain(
      "SECRET_INCONSCIENT_XYZ",
    );
  });

  it("l'acteur voit le background (conscient)", () => {
    expect(buildActorSystem(withInconscient, "une consigne")).toContain("BACKGROUND_PUBLIC");
  });
});
