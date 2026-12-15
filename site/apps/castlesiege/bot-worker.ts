import { think, type BotLevel, type Style } from "./bot";
import type { Action, GameState, Ruleset } from "./engine/index";

export interface Search {
  state: GameState;
  ruleset: Ruleset;
  level: BotLevel;
  style: Style;
  seed: number;
}

export type Reply = Action | { error: string };

self.onmessage = async ({ data }: MessageEvent<Search>) => {
  const { state, ruleset, level, style, seed } = data;
  try {
    const action = await think(state, ruleset, level, style, {
      seed,
      signal: new AbortController().signal,
    });
    self.postMessage(action);
  } catch (err) {
    self.postMessage({
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
