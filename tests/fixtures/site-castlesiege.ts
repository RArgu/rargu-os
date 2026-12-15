import { mulberry32 } from "../../site/apps/castlesiege/ai/rng";
import {
  applyAction,
  createInitialState,
  legalActions,
  type Action,
} from "../../site/apps/castlesiege/engine/index";
import { LEVELS, STYLES } from "../../site/apps/castlesiege/bot";
import { RULESET } from "../../site/apps/castlesiege/session";

// Like castlesiege-long-game.ts, with captures first to reach the Hard endgame search.
export function game(length: number) {
  const rng = mulberry32(2);
  const states = [createInitialState(RULESET)];
  const actions: Action[] = [];
  for (let i = 0; i < length; i++) {
    const state = states[i];
    const next = legalActions(state, RULESET).flatMap((action) => {
      const r = applyAction(state, RULESET, action);
      return r.ok && r.state.status.state === "playing"
        ? [{ action, state: r.state }]
        : [];
    });
    const captures = next.filter(
      (n) => n.state.pieces.length < state.pieces.length,
    );
    const choices = captures.length ? captures : next;
    const move = choices[Math.floor(rng() * choices.length)];
    actions.push(move.action);
    states.push(move.state);
  }
  return { states, actions };
}

// Original think() at Easy, Normal and Hard. bot-worker.test.ts checks each answer against src.
const moves = [
  [0, "white:sword:0@2,4", "white:sword:0@3,3", "white:sword:0@3,3"],
  [7, "black:sword:1@3,5", "black:sword:1@3,5", "black:hammer:0@3,4"],
  [27, "black:spear:1@5,4", "black:spear:1@5,4", "black:spear:1@5,4"],
  [50, "white:hammer:2@2,3", "white:hammer:2@2,3", "white:hammer:2@2,3"],
  [63, "black:sword:1@5,5", "black:sword:1@5,5", "black:sword:1@5,5"],
  [84, "white:bow:0@2,0", "white:bow:0@2,0", "white:king:0@6,2"],
  [99, "black:sword:1@5,5", "black:sword:1@5,5", "black:sword:1@5,5"],
  [112, "white:king:0@4,4", "white:king:0@4,4", "white:king:0@4,4"],
  [123, "black:sword:1@5,6", "black:sword:1@5,6", "black:sword:1@6,5"],
  [138, "white:king:0@6,7", "white:king:0@6,7", "white:bow:1@5,3"],
  [150, "white:king:0@5,6", "white:bow:0@1,0", "white:bow:0@1,0"],
  [169, "black:bow:1@4,5", "black:bow:1@4,5", "black:bow:1@4,5"],
  [186, "white:bow:0@1,2", "white:bow:0@0,3", "white:bow:0@1,2"],
  [202, "white:king:0@4,4", "white:king:0@4,4", "white:bow:0@4,3"],
  [211, "black:bow:1@5,6", "black:bow:1@5,6", "black:bow:1@5,6"],
  [214, "white:king:0@4,6", "white:king:0@4,6", "white:king:0@6,6"],
  [217, "black:king:0@1,4", "black:bow:1@5,3", "black:bow:1@5,3"],
  [218, "white:king:0@4,6", "white:king:0@4,6", "white:king:0@6,6"],
  [233, "black:king:0@1,3", "black:king:0@0,4", "black:bow:1@4,3"],
  [300, "white:bow:0@4,0", "white:king:0@4,2", "white:bow:0@4,0"],
] as const;

export const keyOf = (a: Action) => `${a.piece}@${a.to.x},${a.to.y}`;

export function botCases() {
  const { states } = game(300);
  return moves.flatMap(([ply, ...answers]) =>
    LEVELS.map((level, i) => ({
      search: {
        state: states[ply],
        ruleset: RULESET,
        level,
        style: STYLES[ply % 3].value,
        seed: ply + 1,
      },
      expected: answers[i],
    })),
  );
}
