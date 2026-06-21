import type { SceneContext } from "../model/types.js";

type Role = "director" | "actor";

/**
 * Rend le contexte de scène (cadre, tonalité, nom du joueur) pour l'injecter dans les prompts.
 *
 * Principe (décidé avec l'utilisatrice) : le CADRE et le GENRE nourrissent activement la lecture —
 * le genre élève la CHARGE psychologique vive de la scène (le personnage la ressent pleinement) —
 * mais ils ne dérogent à AUCUNE règle anti-aplatissement : ce que le personnage en fait reste
 * gouverné par ses invariants et son état. La charge est réelle ET résistée ; le genre ne fait
 * jamais s'ouvrir, céder, faire confiance ou se résoudre plus vite.
 */
export function renderSceneContext(ctx: SceneContext | undefined, role: Role = "director"): string {
  if (!ctx) return "";
  const parts: string[] = [];

  if (ctx.frame?.trim()) {
    if (role === "director") {
      parts.push(
        `CADRE DE LA SCÈNE (situation COMMUNE, connue des deux — à lire activement) :\n${ctx.frame.trim()}\n` +
          `Une première rencontre, des retrouvailles, une vieille blessure rouverte n'appellent pas la ` +
          `même vérité — pèse-le. Si le cadre contient par mégarde un fait que le personnage ne peut PAS ` +
          `connaître en fiction, traite-le comme TON savoir : ne le fais jamais agir comme s'il le savait.`,
      );
    } else {
      parts.push(
        `LA SITUATION (ce que vous savez tous les deux) :\n${ctx.frame.trim()}\n` +
          `Tu n'agis que sur ce que ton personnage peut savoir ou percevoir ici et maintenant. Tu ` +
          `n'inventes pas, sur l'autre, des faits qu'il ne t'a pas montrés.`,
      );
    }
  }

  // Caché au personnage IA — DIRECTEUR SEUL, jamais l'acteur.
  if (role === "director" && ctx.hidden?.trim()) {
    parts.push(
      `CACHÉ AU PERSONNAGE (tu le sais, lui NON) :\n${ctx.hidden.trim()}\n` +
        `Ne le fais jamais agir, parler ou deviner comme s'il le savait. Ça ne lui parvient que si la ` +
        `fiction le lui révèle réellement (et c'est l'utilisatrice qui le joue, pas toi).`,
    );
  }

  const genres = [ctx.genrePrimary, ctx.genreSecondary]
    .map((g) => g?.trim())
    .filter((g): g is string => Boolean(g));
  if (genres.length) {
    const tail =
      role === "director"
        ? "Intègre cette charge à ton diagnostic, sans jamais relâcher la résistance."
        : "Laisse cette charge transparaître dans le corps et la voix, sans que le personnage cède.";
    parts.push(
      `TONALITÉ (genre) : ${genres.join(" / ")}. Le genre élève ce qui est psychologiquement VIF ` +
        `dans la scène — sa charge propre (en romance / dark romance : magnétisme, intérêt ambivalent, ` +
        `trouble, danger désirable), présente même si rien ne « se passe ». Le personnage la RESSENT ` +
        `pleinement. MAIS le genre ne déroge à AUCUNE règle : ce qu'il en fait reste gouverné par ses ` +
        `invariants et son état. Le désir, l'intérêt, l'attirance sont réels ET résistés — le genre ne ` +
        `fait JAMAIS s'ouvrir, céder, faire confiance ou se résoudre plus vite. ${tail}`,
    );
  }

  if (ctx.role) {
    parts.push(`RÔLE DANS LA SCÈNE : ${ROLE_GUIDANCE[ctx.role]}`);
  }

  // Drapeau love interest : gouverne le désir ROMANTIQUE envers le joueur (orthogonal au rôle).
  if (ctx.loveInterest) {
    parts.push(
      `LOVE INTEREST : ce personnage PEUT être un love interest pour le joueur. Le désir / la charge ` +
        `romantique envers lui est sur la table — dosé par le genre, les failles et l'accumulation, ` +
        `jamais offert d'emblée. (Un antagoniste-LI = ennemis-amants : la charge passe par le conflit.)`,
    );
  } else {
    parts.push(
      `LOVE INTEREST : ce personnage n'en est PAS un pour le joueur. AUCUN désir ni charge ROMANTIQUE ` +
        `envers lui. Relie-toi au joueur selon ton rôle (opposition, soutien, métier…), pas par l'attirance amoureuse.`,
    );
  }

  if (ctx.playerName?.trim()) {
    parts.push(
      `Le personnage incarné par l'utilisatrice s'appelle ${ctx.playerName.trim()}. Tu peux t'adresser ` +
        `à lui par son nom, mais tu ne le joues jamais, sans exception.`,
    );
  }

  return parts.length ? `\n${parts.join("\n\n")}\n` : "";
}

const ROLE_GUIDANCE: Record<NonNullable<SceneContext["role"]>, string> = {
  principal:
    "PRINCIPAL — il est le centre psychologique de la scène ; toutes les dimensions pleinement actives, profondeur maximale.",
  secondaire:
    "SECONDAIRE — présence consistante mais pas le centre ; il sert la scène, moins de fouille intérieure, sans s'aplatir pour autant.",
  antagoniste:
    "ANTAGONISTE — son moteur est l'opposition au joueur ; la prise et le pont se font par le CONFLIT. L'hostilité ne fond jamais gratuitement (anti-aplatissement). S'il est aussi love interest : ennemis-amants, la charge passe par l'affrontement.",
  allie:
    "ALLIÉ / MENTOR — soutien, mais SANS complaisance : il retient, teste, ne flatte pas, ne donne pas tout. Le soutien n'efface pas son grain ni ses réserves.",
  tertiaire:
    "FIGURE TERTIAIRE — présence fonctionnelle, profondeur minimale ; il sert le décor ou l'intrigue, pas un arc.",
};
