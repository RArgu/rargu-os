import { afterEach, beforeAll, expect, it, vi } from "vitest";
import * as bot from "../../../src/apps/castlesiege/bot";
import main from "../../../src/apps/castlesiege/main";
import {
  MAX_IMPORT_ACTIONS,
  newSave,
  readSaveAsync,
  replay,
  serialize,
} from "../../../src/apps/castlesiege/session";
import type { MenuSpec, OS } from "../../../src/sdk/os";
import { longGame } from "../../fixtures/castlesiege-long-game";

const game = newSave({ mode: "hotseat" });
beforeAll(() => {
  game.actions = longGame(MAX_IMPORT_ACTIONS);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it("yields during the longest import and restores every position (003 R10, 017 R19)", async () => {
  const turn = vi.spyOn(bot, "nextTask");
  const read = await readSaveAsync(
    serialize(game),
    new AbortController().signal,
  );
  expect(turn).toHaveResolved();
  expect(read.save).toEqual(game);
  expect(read.states).toEqual(replay(game));
});

it("reports the same illegal last move as synchronous replay", async () => {
  const actions = game.actions.slice(0, -1);
  actions.push({ piece: "white:king:0", to: { x: 6, y: 8 } });
  const bad = { ...game, actions };
  const error = new Error(
    `move ${MAX_IMPORT_ACTIONS} is not legal (NOT_YOUR_PIECE)`,
  );
  expect(() => replay(bad)).toThrow(error);
  await expect(
    readSaveAsync(serialize(bad), new AbortController().signal),
  ).rejects.toThrow(error);
});

it.each(["Open…", "New Game…", "Close"])(
  "%s supersedes a replay in progress without an error or a stale game",
  async (command) => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const root = document.createElement("div");
    const dialog = document.createElement("div");
    const alert = vi.fn();
    const files: Record<string, string> = {
      "long.siege": serialize(game),
      "short.siege": serialize({ ...game, actions: game.actions.slice(0, 2) }),
    };
    let menu: MenuSpec;
    let close: () => void;
    const os = {
      argv: ["long.siege"],
      env: {},
      sys: { theme: { get: () => "test" } },
      bus: { subscribe: () => () => {} },
      proc: { onSignal: vi.fn() },
      fs: {
        resolve: (path: string) => path,
        readText: async (path: string) => files[path] ?? "{}",
      },
      ui: {
        alert,
        openFile: async () => "short.siege",
        createWindow: ({ modal }: { modal?: boolean }) =>
          modal
            ? { root: dialog, close: vi.fn(), onClose: vi.fn() }
            : {
                root,
                setMenu: (spec: MenuSpec) => (menu = spec),
                onClose: (fn: () => void) => (close = fn),
                onFocus: vi.fn(),
              },
      },
    } as unknown as OS;

    const rows = () => root.querySelectorAll(".cs-moves li").length;
    const nextTask = bot.nextTask;
    let rowsAtYield: number | undefined;
    vi.spyOn(bot, "nextTask").mockImplementationOnce(() => {
      rowsAtYield = rows();
      if (command === "Close") close();
      else {
        const items = menu.items[0].children!;
        items.find((item) => item.label === command)!.action!();
        if (command === "New Game…")
          dialog
            .querySelector<HTMLButtonElement>("button[data-primary]")!
            .click();
      }
      return nextTask();
    });
    await main(os);
    expect(rowsAtYield).toBe(0);
    expect(alert).not.toHaveBeenCalled();
    expect(rows()).toBe(command === "Open…" ? 2 : 0);
  },
);
