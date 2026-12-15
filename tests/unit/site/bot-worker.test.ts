// @vitest-environment node
import { globSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { LEVELS, think } from "../../../src/apps/castlesiege/bot";
import {
  defaultRuleset,
  legalActions,
} from "../../../src/apps/castlesiege/engine/index";
import { LEVELS as levels } from "../../../site/apps/castlesiege/bot";
import type { Search } from "../../../site/apps/castlesiege/bot-worker";
import { botCases, keyOf } from "../../fixtures/site-castlesiege";

it.each(["ai", "engine"])(
  "019 R2.c %s has exactly the original files and bytes",
  (dir) => {
    const original = join("src/apps/castlesiege", dir);
    const copy = join("site/apps/castlesiege", dir);
    const files = (cwd: string) =>
      globSync("**/*", { cwd })
        .filter((path) => statSync(join(cwd, path)).isFile())
        .sort();
    const paths = files(original);
    expect(paths.length).toBeGreaterThan(0);
    expect(files(copy)).toEqual(paths);
    for (const file of paths) {
      expect(
        readFileSync(join(copy, file)).equals(
          readFileSync(join(original, file)),
        ),
        file,
      ).toBe(true);
    }
  },
);

// castlesiege/bot.test.ts "returns the synchronous search's move" and "plays a legal move at every level and style".
it("019 R13.a the Worker replies like think() on 20 full states at each level", async () => {
  const worker = {
    postMessage: vi.fn(),
    async onmessage(_e: MessageEvent<Search>) {
      throw new Error("Worker failed to start");
    },
  };
  vi.stubGlobal("self", worker);
  try {
    await import("../../../site/apps/castlesiege/bot-worker");
    const cases = botCases();
    expect(levels).toEqual(LEVELS);
    expect(cases).toHaveLength(60);
    expect(new Set(cases.map(({ search }) => search.state)).size).toBe(20);
    const repeated = cases.find(({ search }) => search.seed === 219)!.search
      .state;
    expect(Object.values(repeated.positionCounts!)).toContain(3);
    expect(legalActions(repeated, defaultRuleset).length).toBeLessThan(
      legalActions({ ...repeated, positionCounts: undefined }, defaultRuleset)
        .length,
    );
    for (const { search, expected } of cases) {
      const { state, level, style, seed } = search;
      const label = `${level.id} seed ${seed}`;
      const action = await think(state, defaultRuleset, level, style, {
        signal: new AbortController().signal,
        seed,
      });
      expect(keyOf(action), label).toBe(expected);
      worker.postMessage.mockClear();
      await worker.onmessage(
        new MessageEvent("message", { data: structuredClone(search) }),
      );
      expect(worker.postMessage.mock.calls, label).toEqual([[action]]);
    }
  } finally {
    vi.unstubAllGlobals();
  }
}, 180_000);
