import { readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { FrameLocator, Locator, Page } from "@playwright/test";
import { LEVELS } from "../../site/apps/castlesiege/bot";
import { chooseKey, endgame, hot, keyMenu, watchWorker } from "./app-steps";
import type { Reply } from "../../site/apps/castlesiege/bot-worker";
import type { Action } from "../../site/apps/castlesiege/engine/index";
import { newSave, serialize } from "../../site/apps/castlesiege/session";
import {
  noteFrequency,
  parseSong,
  songRows,
} from "../../site/apps/music/engine";
import { expect, test } from "../e2e/helpers";
import { botCases, game, keyOf } from "../fixtures/site-castlesiege";
import { audio, audioProbe, needsAudio, visibility } from "./audio";

type App = Page | FrameLocator;
const path = "/apps/castlesiege/";
const workerURL = /\/assets\/bot-worker-[\w-]+\.js$/;
const win = (page: Page) => page.locator('[data-win="castlesiege"]');
const start = (page: Page) =>
  win(page).getByRole("button", { name: /^(Tap to )?start CastleSiege$/i });
const frame = (page: Page) => win(page).locator("iframe");
const moves = (app: App) => app.locator(".cs-moves li");
const turn = (app: App) => app.locator(".cs-turn");
const status = (app: App) => app.locator(".cs-statusbar");
const cell = (app: App, xy: string) =>
  app.locator(`.cs-cell[data-cell="${xy}"]`);
const button = (app: App | Locator, name: string) =>
  app.getByRole("button", { name, exact: true });
const dialog = (app: App) => app.locator("dialog[open]");
const item = (app: App, name: string) =>
  app.getByRole("menu").getByText(name, { exact: true });
const defaults = "Vs bot · Easy · Balanced · Move 1";
const sword = { piece: "white:sword:1", to: { x: 4, y: 3 } };

async function direct(page: Page) {
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
  await expect(page).toHaveTitle("CastleSiege");
  await page.evaluate(() => document.fonts.ready);
}

async function launch(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await start(page).press("Enter");
  const app = frame(page).contentFrame();
  await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
  await expect(app.locator(".cs")).toBeFocused();
  return app;
}

async function menu(app: App, head: string, name: string, sub?: string) {
  await button(app, head).click();
  await item(app, name).click();
  if (sub) await item(app, sub).click();
}

async function open(app: App, text: string | Buffer | null, shortcut = false) {
  const page = app.locator("html").page();
  const pending = page.waitForEvent("filechooser");
  if (shortcut) await app.locator(".cs").press("Control+o");
  else await menu(app, "Game", "Open…");
  const picker = await pending;
  expect(await picker.element().getAttribute("accept")).toBe(".siege");
  await picker.setFiles(
    text === null
      ? []
      : {
          name: "game.siege",
          mimeType: "application/json",
          buffer: Buffer.from(text),
        },
  );
  await expect(app.locator("input[type=file]")).toHaveCount(0);
}

async function move(app: App, from = "4,2", to = "4,3") {
  await cell(app, from).click();
  await expect(cell(app, to)).toHaveClass(/\bt-(move|attack)\b/);
  await cell(app, to).click();
}

async function checks(page: Page, sub?: string) {
  await button(page, sub ? "Options" : "Game").click();
  if (sub) await item(page, sub).click();
  const labels = await page
    .locator(".menu")
    .last()
    .locator(".menu-item:has(.check) .menu-label")
    .allTextContents();
  if (sub) await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  return labels;
}

function shown(app: App) {
  return app.locator(".cs").evaluate((root) => ({
    status: root.querySelector(".cs-statusbar")!.textContent,
    turn: root.querySelector(".cs-turn")!.textContent,
    moves: [...root.querySelectorAll(".cs-moves li")].map((e) => e.textContent),
    pieces: [...root.querySelectorAll<HTMLElement>(".cs-piece")]
      .map((p) => p.dataset.piece + " " + p.style.transform)
      .sort(),
  }));
}

// castlesiege-sheet.spec.ts R1.a White, R1.b fresh defaults, R2.a wide layout. Board keys from main.ts.
test("R1.a R2.b R14 the whole board fits, supports keys and keeps the game through a theme change", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await direct(page);
  await expect(status(page)).toHaveText(defaults);
  await expect(turn(page)).toHaveText("Your move (White).");
  await expect(page.locator(".cs-cell")).toHaveCount(63);
  await expect(page.locator(".cs-piece")).toHaveCount(26);
  await expect(page.locator(".cs-ref-item")).toHaveCount(6);
  await expect(page.locator(".cs")).toHaveCSS("font-size", "16px");
  await expect(page.locator(".cs-cell").first()).toHaveCSS("width", "40px");
  expect(
    await page.evaluate(() => {
      const elements = [
        ...document.querySelectorAll(
          ".cs-cell,.cs-ref-item,.cs-actions button,.cs-statusbar,.cs-moves,.menubar-item",
        ),
      ];
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        elements.every((el) => {
          const b = el.getBoundingClientRect();
          return (
            b.left >= -1 &&
            b.right <= innerWidth + 1 &&
            b.top >= -1 &&
            b.bottom <= innerHeight + 1 &&
            b.width > 0 &&
            b.height > 0
          );
        })
      );
    }),
  ).toBe(true);
  await cell(page, "4,2").click();
  await expect(cell(page, "4,3")).toHaveAccessibleName("e4, move here");
  await cell(page, "4,2").press("Escape");
  await expect(page.locator(".cs-cell.sel")).toHaveCount(0);
  await menu(page, "Options", "Opponent", "Hot-seat");
  await cell(page, "4,2").press("Enter");
  await page.keyboard.press("ArrowUp");
  await expect(cell(page, "4,3")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(moves(page)).toHaveText(["1. Sword e3–e4"]);
  const before = await shown(page);
  const color = () =>
    page.locator(".cs").evaluate((e) => getComputedStyle(e).backgroundColor);
  const day = await color();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(color).not.toBe(day);
  expect(await shown(page)).toEqual(before);
  await page.reload();
  await expect(status(page)).toHaveText(defaults);
  await expect(moves(page)).toHaveCount(0);
});

// castlesiege-sheet.spec.ts R4.a exact menus, R12.a Play online.
// A phone's taller title bar leaves the frame a few px shorter than the page.
test("R2.b a pointer start stays at the top with no focus ring until a key", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await start(page).click();
  const app = frame(page).contentFrame();
  const root = app.locator(".cs");
  await expect(root).toBeFocused();
  // Two frames: a scroll by focus() shows in the next one.
  await root.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  expect(await root.evaluate(() => document.scrollingElement!.scrollTop)).toBe(
    0,
  );
  await expect(root).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Shift");
  await expect(app.locator("html")).not.toHaveClass(/quiet/);
});

// Codex review 019, finding 9: 12 px on each side of the still did nothing.
test("R9.a a press near the edge of the still starts the game on a touch screen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  test.skip(
    !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
    "Only a touch screen starts from the whole still",
  );
  const box = (await win(page).locator("picture img").boundingBox())!;
  const [x, y] = [box.x + 3, box.y + box.height / 2];
  // Chromium can send a near miss to the closest button, so check the target too.
  expect(
    await start(page).evaluate(
      (el, [x, y]) => document.elementFromPoint(x, y) === el,
      [x, y],
    ),
  ).toBe(true);
  await page.touchscreen.tap(x, y);
  await expect(frame(page)).toHaveCount(1);
});

// Codex review 019, finding 11.
test("R13.a Hot-seat ends the Worker that already replied", async ({
  page,
}) => {
  await watchWorker(page, false);
  await direct(page);
  await move(page);
  await expect(moves(page)).toHaveCount(2);
  await expect(turn(page)).toContainText("Your move");
  expect(await page.evaluate(() => window.turns[0].stopped)).toBe(false);
  await menu(page, "Options", "Opponent", "Hot-seat");
  expect(await page.evaluate(() => window.turns[0].stopped)).toBe(true);
});

// Codex review 019, finding 10.
test("R11.a a menu names its active item for assistive technology", async ({
  page,
}) => {
  await direct(page);
  await button(page, "Options").press("ArrowDown");
  const popup = page.getByRole("menu");
  await popup.press("ArrowDown");
  const id = await popup.getAttribute("aria-activedescendant");
  expect(id).toBeTruthy();
  await expect(page.locator("#" + id)).toHaveClass(/\bactive\b/);
  await popup.press("Escape");
  await button(page, "Game").press("ArrowDown");
  await expect(popup.getByRole("menuitem", { name: "Undo" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

// As on today's site: a text field shows its ring after a pointer start too.
test("R2.b Notes shows the ring on its text, and leaving an app ends the quiet start", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  const notes = page.locator('[data-win="notes"]');
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('[data-go="notes"]').click();
  const app = notes.locator("iframe").contentFrame();
  await expect(app.locator("textarea")).toBeFocused();
  await expect(app.locator("html")).toHaveClass(/quiet/);
  await expect(app.locator("textarea")).toHaveCSS("outline-style", "solid");
  await notes.focus();
  await expect(app.locator("html")).not.toHaveClass(/quiet/);
});

test("R2.b menu order, shortcuts, About and a separate online tab", async ({
  page,
  context,
}) => {
  const external = "https://castlesiege.fly.dev/";
  const requests: string[] = [];
  const opened: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await context.route("https://castlesiege.fly.dev/**", (route) => {
    opened.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "Offline test" });
  });
  await direct(page);
  await expect(page.locator(".menubar-item")).toHaveText([
    "Game",
    "Options",
    "Help",
  ]);
  const labels = page.locator(".menu").last().locator(".menu-label");
  await button(page, "Game").click();
  await expect(labels).toHaveText([
    "New Game…",
    "Undo",
    "Flip board",
    "Save…",
    "Open…",
    "Close",
  ]);
  await expect(page.locator(".menu-shortcut")).toHaveText([
    "F2",
    "Ctrl+Z",
    "Ctrl+S",
    "Ctrl+O",
  ]);
  await page.keyboard.press("Escape");
  await button(page, "Options").click();
  await expect(page.locator(".menu").first().locator(".menu-label")).toHaveText(
    ["Opponent", "Bot level", "Bot style", "Music"],
  );
  await expect(item(page, "Music").locator("..").locator(".check")).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  for (const [sub, choices, selected] of [
    ["Opponent", ["Bot", "Hot-seat"], "Bot"],
    ["Bot level", ["Easy", "Normal", "Hard"], "Easy"],
    ["Bot style", ["Defensive", "Balanced", "Aggressive"], "Balanced"],
  ] as const) {
    await menu(page, "Options", sub);
    await expect(labels).toHaveText([...choices]);
    await expect(
      page
        .locator(".menu")
        .last()
        .locator(".menu-item:has(.check) .menu-label"),
    ).toHaveText([selected]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  for (const [sub, choice] of [
    ["Bot level", "Hard"],
    ["Bot level", "Easy"],
    ["Bot style", "Defensive"],
    ["Bot style", "Balanced"],
  ]) {
    await menu(page, "Options", sub, choice);
    expect(await checks(page, sub)).toEqual([choice]);
    await expect(status(page)).toContainText(choice);
  }
  await button(page, "Help").press("ArrowDown");
  await expect(labels).toHaveText(["Play online ↗", "About"]);
  await item(page, "About").click();
  await expect(dialog(page)).toHaveAccessibleName("About CastleSiege");
  await expect(dialog(page)).toContainText(
    "CastleSiege, a strategy game by Rodrigo Arguello.",
  );
  await button(page, "OK").press("Enter");
  await expect(button(page, "Help")).toBeFocused();
  expect(opened).toEqual([]);
  const popup = context.waitForEvent("page");
  await menu(page, "Help", "Play online ↗");
  await expect(await popup).toHaveURL(external);
  expect(opened).toEqual([external]);
  expect(requests.filter((url) => url.startsWith(external))).toEqual([]);
});

// castlesiege-sheet.spec.ts R6.a New Game and the checks after changing opponents. R12.a is new.
test("R12.a New Game has a modal level menu for pointer and keys, with one Escape per level", async ({
  page,
}) => {
  await direct(page);
  const newGame = page.locator(".cs-actions").getByText("New Game");
  const panel = dialog(page);
  const level = button(panel, "Bot level");
  await newGame.click();
  await expect(page.locator("dialog:modal")).toHaveAccessibleName("New Game");
  await expect(
    page.getByRole("radio", { name: "Against the bot" }),
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "White (moves first)" }),
  ).toBeChecked();
  await expect(level).toHaveText("Easy");
  await level.click();
  const popup = panel.getByRole("menu");
  await expect(popup.locator(".menu-label")).toHaveText([
    "Easy",
    "Normal",
    "Hard",
  ]);
  await expect(level).toHaveAttribute("aria-expanded", "true");
  await popup.getByText("Hard").click();
  await expect(level).toHaveText("Hard");
  // A resting pointer can mark its row again between the arrow key and Enter.
  await page.mouse.move(0, 0);
  await level.press("ArrowDown");
  await expect(popup.locator(".menu-item:has(.check)")).toHaveText("Hard");
  await chooseKey(popup, "Normal");
  await expect(level).toHaveText("Normal");
  await expect(level).toBeFocused();
  await level.press("ArrowUp");
  await page.keyboard.press("Escape");
  await expect(level).toHaveAttribute("aria-expanded", "false");
  await expect(level).toBeFocused();
  await button(panel, "OK").click();
  await expect(status(page)).toHaveText("Vs bot · Normal · Balanced · Move 1");
  await cell(page, "3,0").press("F2");
  await level.press("Enter");
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(cell(page, "3,0")).toBeFocused();
  await menu(page, "Game", "New Game…");
  await page.getByText("Two players, one device").click();
  await expect(level).toBeHidden();
  await button(panel, "Cancel").click();
  await expect(status(page)).toContainText("Vs bot · Normal");
  await newGame.click();
  await button(panel, "Close").click();
  await expect(panel).toHaveCount(0);
  await newGame.click();
  await level.click();
  await popup.getByText("Hard").click();
  await button(panel, "OK").click();
  await expect(status(page)).toContainText("Vs bot · Hard");
});

// castlesiege-sheet.spec.ts R6.a both Undo controls and Ctrl/Command+Z after a reply, R5.a switching opponents.
test("R2.b Undo, history preview, board orientation and hot-seat agree after the bot replies", async ({
  page,
}) => {
  await direct(page);
  const undo = button(page, "Undo");
  async function undoState(off: boolean) {
    if (off) await expect(undo).toBeDisabled();
    else await expect(undo).toBeEnabled();
    await button(page, "Game").click();
    expect(
      await item(page, "Undo")
        .locator("..")
        .evaluate((el) => el.classList.contains("disabled")),
    ).toBe(off);
    await page.keyboard.press("Escape");
  }
  await undoState(true);
  await move(page);
  await expect(moves(page)).toHaveCount(2);
  await undoState(false);
  await moves(page).first().click();
  await expect(turn(page)).toHaveText(
    "Looking at move 1. Click the board to go back.",
  );
  await expect(moves(page).first()).toHaveClass("on");
  await cell(page, "4,3").click();
  await expect(turn(page)).toHaveText("Your move (White).");
  await cell(page, "4,3").press("ControlOrMeta+z");
  await undoState(true);
  await move(page);
  await expect(moves(page)).toHaveCount(2);
  await menu(page, "Game", "Undo");
  await expect(moves(page)).toHaveCount(0);
  await undoState(true);
  await menu(page, "Game", "Flip board");
  await expect(cell(page, "0,0")).toHaveAttribute("data-row", "0");
  expect(await checks(page)).toEqual(["Flip board"]);
  await menu(page, "Options", "Opponent", "Hot-seat");
  await move(page);
  await expect(turn(page)).toHaveText("Black to move.");
  await move(page, "4,6", "4,5");
  await expect(moves(page)).toHaveCount(2);
  await undo.click();
  await expect(moves(page)).toHaveCount(1);
  await cell(page, "4,6").click();
  await expect(cell(page, "4,5")).toHaveClass(/t-move/);
  await menu(page, "Options", "Opponent", "Bot");
  await expect(page.locator(".cs-cell.sel, .cs-cell.t-move")).toHaveCount(0);
  await expect(moves(page)).toHaveCount(2);
  await expect(status(page)).toHaveText("Vs bot · Easy · Balanced · Move 2");
});

// castlesiege-sheet.spec.ts R10.a four moves at Normal, Defensive. host-files.spec.ts R6.a download, R6.b canceled picker.
test("R2.b R12.a Save, link, canceled names and dirty Open preserve the chosen game", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "Game", "New Game…");
  await page.getByText("Two players, one device").click();
  await button(page, "OK").click();
  await menu(page, "Options", "Bot level", "Normal");
  await menu(page, "Options", "Bot style", "Defensive");
  for (const [from, to] of [
    ["4,2", "4,4"],
    ["4,6", "4,7"],
    ["4,4", "4,6"],
    ["2,6", "2,7"],
  ])
    await move(page, from, to);
  await expect(status(page)).toHaveText("Hot-seat · Move 3");
  const before = await shown(page);
  await page.keyboard.press("Control+s");
  const name = dialog(page).getByRole("textbox");
  await expect(name).toHaveValue("game.siege");
  await button(page, "Cancel").click();
  await expect(page.locator(".host-dl")).toHaveCount(0);
  await menu(page, "Game", "Save…");
  await expect(name).toBeFocused();
  await name.fill("four");
  let download = page.waitForEvent("download");
  await name.press("Enter");
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("four.siege");
  const data = await readFile(await saved.path());
  expect(JSON.parse(data.toString())).toEqual({
    ...newSave({ mode: "hotseat", level: "normal", style: -1 }),
    actions: endgame.slice(0, 4),
  });
  download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download four.siege" }).click();
  expect((await readFile(await (await download).path())).equals(data)).toBe(
    true,
  );
  await button(page, "Dismiss download").click();
  await expect(page.locator(".host-dl")).toHaveCount(0);
  await menu(page, "Game", "Close");
  await button(dialog(page), "Cancel").click();
  await open(page, null, true);
  expect(await shown(page)).toEqual(before);
  await page.reload();
  await expect(status(page)).toHaveText(defaults);
  await menu(page, "Options", "Opponent", "Hot-seat");
  await move(page);
  await menu(page, "Game", "Flip board");
  await open(page, data);
  await expect(moves(page)).toHaveCount(4);
  expect(await shown(page)).toEqual(before);
  expect(await checks(page)).toEqual([]);
  expect(await checks(page, "Opponent")).toEqual(["Hot-seat"]);
  expect(await checks(page, "Bot level")).toEqual(["Normal"]);
  expect(await checks(page, "Bot style")).toEqual(["Defensive"]);
});

// castlesiege-sheet.spec.ts R10 damaged settings, missing fields and over-long games.
// castlesiege-sheet-perf.spec.ts R10 longest replay and illegal last move. host-files.spec.ts R6 large imports.
test("R12.a an invalid Open preserves the game, 500 moves and 8 MiB are accepted", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { actions } = game(501);
  const valid = {
    ...newSave({ mode: "hotseat" }),
    actions: actions.slice(0, 500),
  };
  const limit = 8 * 1024 * 1024;
  await direct(page);
  await open(page, hot([sword]));
  await expect(moves(page)).toHaveCount(1);
  const before = await shown(page);
  for (const [text, error] of [
    ["{", "not JSON"],
    [JSON.stringify({ ...valid, mode: {} }), "mode in this save is damaged"],
    [
      JSON.stringify({ ...valid, human: undefined }),
      "human in this save is damaged",
    ],
    [
      JSON.stringify({ ...valid, level: "expert" }),
      "level in this save is damaged",
    ],
    [JSON.stringify({ ...valid, style: 2 }), "style in this save is damaged"],
    [hot(actions), "over 500 moves"],
    [
      hot([
        ...actions.slice(0, 499),
        { piece: "white:king:0", to: { x: 6, y: 8 } },
      ]),
      "move 500 is not legal",
    ],
    [hot([]).padEnd(limit + 1), "File too large"],
  ]) {
    await open(page, text, true);
    await expect(dialog(page)).toContainText(error);
    await button(dialog(page), "OK").click();
    expect(await shown(page)).toEqual(before);
  }
  await open(page, serialize(valid).padEnd(limit), true);
  await expect(moves(page)).toHaveCount(500);
  await expect(turn(page)).toHaveText("White to move.");
});

// castlesiege-sheet.spec.ts 002 R10 host close/restart, R1.b defaults. Game > Close is new in 019.
test("R7.a clean Close, dirty Cancel and Close, focus on Start and a fresh restart", async ({
  page,
}) => {
  const app = await launch(page);
  async function closed() {
    await expect(frame(page)).toHaveCount(0);
    await expect(win(page).locator("picture img")).toBeVisible();
    await expect(start(page)).toBeFocused();
    await expect(win(page).locator(".app-state a")).toHaveCount(0);
    await start(page).press("Enter");
    await expect(status(app)).toHaveText(defaults);
    await expect(moves(app)).toHaveCount(0);
  }
  await keyMenu(app, "Game", "Close");
  await closed();
  await open(app, hot([sword]), true);
  await expect(moves(app)).toHaveCount(1);
  const before = await shown(app);
  await keyMenu(app, "Game", "Close");
  await expect(dialog(app).locator(".dialog-buttons button")).toHaveText([
    "Close",
    "Cancel",
  ]);
  await button(dialog(app), "Cancel").press("Enter");
  expect(await shown(app)).toEqual(before);
  await keyMenu(app, "Game", "Close");
  await page.keyboard.press("Escape");
  await expect(dialog(app)).toHaveCount(0);
  expect(await shown(app)).toEqual(before);
  await keyMenu(app, "Game", "Close");
  await button(dialog(app).locator(".dialog-buttons"), "Close").press("Enter");
  await closed();
});

test("R7.a Undo to zero moves makes direct Close reload without a prompt", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "Options", "Opponent", "Hot-seat");
  await move(page);
  await button(page, "Undo").click();
  await expect(moves(page)).toHaveCount(0);
  const reload = page.waitForEvent("load");
  await menu(page, "Game", "Close");
  await reload;
  await expect(status(page)).toHaveText(defaults);
});

async function held(page: Page, index = 0) {
  await expect
    .poll(() => page.evaluate((i) => !!window.turns[i]?.result, index), {
      timeout: 15000,
    })
    .toBe(true);
  await expect(turn(page)).toHaveText("The bot is thinking…");
  return page.evaluate((i) => window.turns[i].search, index);
}

async function frozen(page: Page, hold: boolean) {
  await watchWorker(page, hold);
  await page.clock.install();
  await direct(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

// castlesiege-sheet.spec.ts R5 search seam, R6.a bot reply. 019 also checks the actual bundle on the 60 unit inputs.
test("R13.a only a bot turn loads the built Worker, which matches the original moves at all levels", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const cases = botCases();
  const urls: string[] = [];
  page.on("request", (r) => {
    if (workerURL.test(r.url())) urls.push(r.url());
  });
  await watchWorker(page, false);
  await direct(page);
  await menu(page, "Options", "Opponent", "Hot-seat");
  await move(page);
  expect(urls).toEqual([]);
  const { actions } = game(218);
  const file = serialize({
    ...newSave({ human: "black", level: "hard", style: 1 }),
    actions,
  });
  await open(page, file);
  await expect(moves(page)).toHaveCount(219, { timeout: 15000 });
  expect(urls).toHaveLength(1);
  const input = cases.find(
    (c) => c.search.seed === 219 && c.search.level.id === "hard",
  )!;
  expect(await page.evaluate(() => window.turns[0].search)).toEqual({
    ...input.search,
    style: 1,
  });
  await expect(turn(page)).toHaveText("Your move (Black).");
  await expect(moves(page).last()).toContainText("King");
  await expect(cell(page, "6,6")).toHaveAccessibleName("g7, White King");
  await expect(cell(page, "0,0")).toHaveAttribute("data-row", "0");
  const replies = await page.evaluate(
    async ({ url, requests }) => {
      const worker = new Worker(url, { type: "module" });
      const results: Action[] = [];
      try {
        for (const request of requests) {
          const answer = await new Promise<Action>((resolve, reject) => {
            worker.onerror = (e) => reject(new Error(e.message));
            worker.onmessage = ({ data }: MessageEvent<Reply>) =>
              "error" in data ? reject(new Error(data.error)) : resolve(data);
            worker.postMessage(request);
          });
          results.push(answer);
        }
        return results;
      } finally {
        worker.terminate();
      }
    },
    { url: urls[0], requests: cases.map((c) => c.search) },
  );
  expect(replies.map(keyOf)).toEqual(cases.map((c) => c.expected));
});

// castlesiege-sheet.spec.ts R5.a three moves, R5 level/style on the next search, late replies ignored.
test("R2.b options apply to the next search and Hot-seat keeps three moves for Black", async ({
  page,
}) => {
  await frozen(page, true);
  await move(page);
  expect(await held(page)).toMatchObject({
    level: LEVELS[0],
    style: 0,
    seed: 2,
  });
  await menu(page, "Options", "Bot level", "Normal");
  await menu(page, "Options", "Bot style", "Aggressive");
  expect(await page.evaluate(() => window.turns.map((t) => t.stopped))).toEqual(
    [false],
  );
  await page.evaluate(() => window.turns[0].release());
  await page.clock.runFor(300);
  await expect(moves(page)).toHaveCount(2);
  await expect(status(page)).toHaveText(
    "Vs bot · Normal · Aggressive · Move 2",
  );
  await move(page, "2,2", "2,3");
  expect(await held(page, 1)).toMatchObject({
    level: LEVELS[1],
    style: 1,
    seed: 4,
  });
  await menu(page, "Options", "Opponent", "Hot-seat");
  await page.evaluate(() => window.turns[1].release());
  await page.clock.runFor(300);
  await expect(moves(page)).toHaveCount(3);
  await expect(turn(page)).toHaveText("Black to move.");
  await cell(page, "3,8").click();
  await expect(page.locator(".cs-cell.t-move").first()).toBeVisible();
  await page.locator(".cs-cell.t-move").first().click();
  await expect(moves(page)).toHaveCount(4);
});

// castlesiege-sheet.spec.ts R5 pending search and delay, 002 R10 Close and restart. The clock never advances during input.
for (const phase of ["search", "delay"] as const) {
  for (const command of [
    "New Game",
    "Undo",
    "Hot-seat",
    "Open",
    "Close",
    "cancel Open",
    "invalid Open",
  ] as const) {
    test(`R13.a ${command} during the ${phase}`, async ({ page }) => {
      await frozen(page, phase === "search");
      const invalid: string[] = [];
      page.on("console", (m) => {
        if (/not allowed|bot is stuck/.test(m.text())) invalid.push(m.text());
      });
      await move(page);
      await held(page);
      await expect(moves(page)).toHaveCount(1);
      if (phase === "delay") await page.clock.runFor(299);
      await expect(moves(page)).toHaveCount(1);
      if (command === "New Game") {
        await menu(page, "Game", "New Game…");
        await button(dialog(page), "OK").click();
      } else if (command === "Undo") await button(page, "Undo").click();
      else if (command === "Hot-seat")
        await menu(page, "Options", "Opponent", "Hot-seat");
      else if (command === "Close") {
        await menu(page, "Game", "Close");
        await button(dialog(page).locator(".dialog-buttons"), "Close").press(
          "Enter",
        );
      } else if (command === "Open") {
        await open(page, hot([sword]), true);
        await expect(status(page)).toHaveText("Hot-seat · Move 1");
      } else if (command === "cancel Open") await open(page, null, true);
      else {
        await open(page, "broken", true);
        await expect(dialog(page)).toContainText("The current game stays.");
        await button(page, "OK").click();
      }
      const keep = command === "cancel Open" || command === "invalid Open";
      expect(
        await page.evaluate(() => window.turns.map((t) => t.stopped)),
      ).toEqual([!keep]);
      if (phase === "search")
        await page.evaluate(() => window.turns[0].release());
      if (command === "Close") {
        const reload = page.waitForEvent("load");
        await page.clock.runFor(300);
        await reload;
        await expect(status(page)).toHaveText(defaults);
      } else await page.clock.runFor(300);
      const black = command === "Hot-seat" || command === "Open";
      await expect(moves(page)).toHaveCount(keep ? 2 : black ? 1 : 0);
      await expect(turn(page)).toHaveText(
        black ? "Black to move." : "Your move (White).",
      );
      expect(invalid).toEqual([]);
    });
  }
}

// castlesiege-sheet.spec.ts 008 R2.b first bot move closes Game, returns focus and enables Undo.
test("R2.b playing Black, the first bot move updates an open Game menu", async ({
  page,
}) => {
  await frozen(page, true);
  await page.keyboard.press("F2");
  await page.getByText("Black", { exact: true }).click();
  await button(page, "OK").click();
  await held(page);
  await button(page, "Game").press("ArrowDown");
  await expect(item(page, "Undo").locator("..")).toHaveClass(/disabled/);
  await page.evaluate(() => window.turns[0].release());
  await page.clock.runFor(300);
  await expect(moves(page)).toHaveCount(1);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(button(page, "Game")).toBeFocused();
  await expect(button(page, "Undo")).toBeEnabled();
  await expect(turn(page)).toHaveText("Your move (Black).");
});

test("R13.a a Worker load failure reports the stuck bot and leaves Undo usable", async ({
  page,
  errors,
}) => {
  await page.route(workerURL, (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  const stuck = page.waitForEvent("console", (msg) =>
    msg.text().includes("The bot is stuck:"),
  );
  await direct(page);
  await move(page);
  await stuck;
  await expect(page.locator(".cs")).not.toHaveClass(/thinking/);
  await expect(moves(page)).toHaveCount(1);
  await button(page, "Undo").click();
  await expect(moves(page)).toHaveCount(0);
  for (const err of errors.slice())
    if (/^console: .*(status of 503|bot-worker-)/i.test(err))
      errors.splice(errors.indexOf(err), 1);
});

// castlesiege-sheet.spec.ts R11.a only the move list scrolls, even if the bot replies off screen.
test("R2.b R6.a a hidden bot move keeps the camera and focus, then shows the final board", async ({
  page,
}) => {
  await watchWorker(page, true);
  const app = await launch(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { actions } = game(41);
  await open(app, serialize({ ...newSave(), actions }), true);
  await expect(moves(app)).toHaveCount(41);
  const root = app.locator(".cs");
  await expect
    .poll(() => root.evaluate(() => !!window.turns[0]?.result))
    .toBe(true);
  const sheet = () =>
    page.evaluate(() => ({
      camera: document.getElementById("world")!.style.transform,
      focus: document.activeElement?.id,
    }));
  await page.evaluate(() => {
    document.getElementById("zIn")!.focus();
    document
      .getElementById("vp")!
      .dispatchEvent(new WheelEvent("wheel", { deltaX: 3000 }));
  });
  await expect(win(page)).not.toBeInViewport();
  await expect(app.locator("html")).toHaveAttribute("data-seen", "false");
  await expect(page.locator("#zIn")).toBeFocused();
  const before = await sheet();
  const list = app.locator(".cs-moves");
  expect(
    await list.evaluate((el) => {
      el.scrollTop = 0;
      return el.scrollHeight > el.clientHeight;
    }),
  ).toBe(true);
  const reply = await root.evaluate(() => {
    const turn = window.turns[0];
    turn.release();
    return turn.result as Action;
  });
  await expect(moves(app)).toHaveCount(42);
  expect(
    await list.evaluate(
      (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
    ),
  ).toBe(true);
  expect(await sheet()).toEqual(before);
  await expect(app.locator(".cs-piece").first()).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await page.evaluate(() =>
    document
      .getElementById("vp")!
      .dispatchEvent(new WheelEvent("wheel", { deltaX: -3000 })),
  );
  await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
  await landed(app, reply.piece, `${reply.to.x},${reply.to.y}`);
});

async function landed(app: App, piece: string, xy: string) {
  const offset = await app
    .locator(`[data-piece="${piece}"]`)
    .evaluate(async (el, xy) => {
      await new Promise(requestAnimationFrame);
      const a = el.getBoundingClientRect();
      const b = document
        .querySelector(`[data-cell="${xy}"]`)!
        .getBoundingClientRect();
      return Math.hypot(a.left - b.left, a.top - b.top);
    }, xy);
  expect(offset).toBeLessThan(1);
}

async function hidden(page: Page, value: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);
  await expect(page.locator("html")).toHaveAttribute(
    "data-seen",
    String(!value),
  );
}

async function end(page: Page) {
  await open(page, hot(endgame));
  await expect(moves(page)).toHaveCount(6);
  await expect(page.locator(".cs-mini[title='Black Sword']")).toHaveCount(1);
}

const victory = (page: Page) => page.locator(".cs-victory");
async function winGame(page: Page) {
  await move(page, "4,7", "3,8");
  await expect(victory(page)).toBeVisible();
  await expect(victory(page).locator(".cs-victory-title")).toHaveText(
    "White Wins!",
  );
  await expect(victory(page).locator(".cs-victory-why")).toHaveText(
    "The King has fallen.",
  );
  await expect(turn(page)).toHaveText("White wins: the King has fallen.");
}

// castlesiege-sheet.spec.ts R9.a slides, King drop and title flash, including a change during a win.
test("R14 reduced motion starts and stops during play, with no slide or win animation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await direct(page);
  await end(page);
  await page.evaluate(() => {
    document.addEventListener(
      "transitionrun",
      () => (document.body.dataset.slide = "yes"),
    );
  });
  await winGame(page);
  await landed(page, sword.piece, "3,8");
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-slide", "yes");
  await expect(page.locator(".cs-victory-title")).toBeVisible();
  await button(page, "Look at the board").click();
  await expect(victory(page)).toBeHidden();
  await button(page, "Undo").click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
  await page.evaluate(() => {
    const hold = () => document.getAnimations().forEach((a) => a.pause());
    document.addEventListener("transitionrun", hold);
    document.addEventListener("animationstart", hold);
  });
  await winGame(page);
  await expect(page.locator("body")).toHaveAttribute("data-slide", "yes");
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
  await landed(page, sword.piece, "3,8");
  await expect(page.locator(".cs-victory-title")).toBeVisible();
  await button(victory(page), "New Game").click();
  await button(dialog(page), "OK").click();
  await expect(moves(page)).toHaveCount(0);
  await expect(victory(page)).toBeHidden();
});

test("R6.a hiding cancels an active slide, a hidden win runs no animation and shows the right board on return", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await direct(page);
  await end(page);
  await page.evaluate(() => {
    document.addEventListener(
      "transitionrun",
      (e) => {
        (e.target as Element).getAnimations().forEach((a) => a.pause());
        document.body.dataset.slide = "yes";
      },
      { once: true },
    );
  });
  await menu(page, "Game", "Flip board");
  await expect(page.locator("body")).toHaveAttribute("data-slide", "yes");
  await hidden(page, true);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
  await winGame(page);
  await landed(page, sword.piece, "3,8");
  await expect(page.locator(".cs-piece").first()).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await expect
    .poll(() =>
      page.evaluate(() => document.getAnimations().map((a) => a.playState)),
    )
    .toEqual(["paused", "paused"]);
  await hidden(page, false);
  await landed(page, sword.piece, "3,8");
  await expect(page.locator(".cs-victory-title")).toBeVisible();
  await button(page, "Look at the board").press("Escape");
  await expect(victory(page)).toBeHidden();
  await expect(cell(page, "3,8")).toHaveAccessibleName("d9, White Sword");
});

const theme = /\/assets\/castlesiege-theme-[\w-]+\.trk$/;
const victoryTune = /\/assets\/castlesiege-victory-[\w-]+\.trk$/;

// castlesiege-sheet.spec.ts R7.a Music off through victory, on after a win, Undo then both tracks.
// This also runs without Web Audio. Inspect the actual files instead of adding an app hook.
test("R2.b R6.a the player and songs load only on first use, never for an already won game", async ({
  page,
}) => {
  const assets = "dist-site/assets/";
  const engine = readdirSync(assets).filter(
    (name) =>
      name.endsWith(".js") &&
      readFileSync(assets + name, "utf8").includes("Not a note:"),
  );
  expect(engine).toHaveLength(1);
  const loads: string[] = [];
  page.on("request", (r) => {
    const url = r.url();
    if (url.endsWith("/" + engine[0])) loads.push("engine");
    if (theme.test(url)) loads.push("theme");
    if (victoryTune.test(url)) loads.push("victory");
  });
  await direct(page);
  await end(page);
  await winGame(page);
  expect(loads).toEqual([]);
  await menu(page, "Options", "Music");
  await button(page, "Options").click();
  await expect(item(page, "Music").locator("..").locator(".check")).toHaveCount(
    1,
  );
  await page.keyboard.press("Escape");
  expect(loads).toEqual([]);
  const first = page.waitForEvent("requestfinished", (r) =>
    theme.test(r.url()),
  );
  await menu(page, "Game", "Undo");
  await first;
  expect(loads).toEqual(["engine", "theme"]);
  await winGame(page);
  await expect.poll(() => loads).toEqual(["engine", "theme", "victory"]);
  await menu(page, "Options", "Music");
  await button(page, "Options").click();
  await expect(item(page, "Music").locator("..").locator(".check")).toHaveCount(
    0,
  );
});

declare global {
  interface Window {
    pitches: number[];
  }
}
async function listen(page: Page) {
  await needsAudio(page);
  await audioProbe(page);
  await page.addInitScript(() => {
    window.pitches = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (time) {
      window.pitches.push(Math.round(this.frequency.value));
      return start.call(this, time);
    };
  });
}

const pitches = (app: App) =>
  app.locator("html").evaluate(() => window.pitches);

function score(track: string) {
  const song = parseSong(
    readFileSync(`site/apps/castlesiege/castlesiege-${track}.trk`, "utf8"),
  );
  return songRows(song).flatMap(({ pattern, row }) =>
    song.patterns[pattern].rows[row]
      .slice(0, 3)
      .filter((c) => c.note > 0 && c.note < 255)
      .map((c) => Math.round(noteFrequency(c.note))),
  );
}

// music.spec.ts R6.a clock and scheduler. Compare every oscillator's note with the file across the pause.
for (const cause of ["pan", "tab", "expand", "direct"] as const)
  test(`R6.a ${cause} suspends in 250 ms, continues the same tune, and respects Music off`, async ({
    page,
  }) => {
    await listen(page);
    const won = cause === "direct";
    const app = won ? page : await launch(page);
    if (won) {
      await direct(page);
      await end(page);
    }
    await keyMenu(app, "Options", "Music");
    await expect.poll(async () => (await audio(app)).peak).toBeGreaterThan(0);
    if (won) {
      const song = page.waitForEvent("requestfinished", (r) =>
        victoryTune.test(r.url()),
      );
      await cell(page, "4,7").click();
      await cell(page, "3,8").evaluate((el) => {
        (el as HTMLButtonElement).click();
        window.pitches = [];
      });
      await song;
      await expect(victory(page)).toBeVisible();
    }
    await expect
      .poll(async () => (await pitches(app)).length)
      .toBeGreaterThan(4);
    const { at, before } = await visibility(page, cause, true, "castlesiege");
    expect(before).toMatchObject({
      contexts: 1,
      state: "running",
      intervals: 1,
    });
    if (cause === "pan") await expect(win(page)).not.toBeInViewport();
    if (cause === "expand")
      await expect(page.locator('[data-win="castlewars"]')).toHaveAttribute(
        "role",
        "dialog",
      );
    await expect(app.locator("html")).toHaveAttribute("data-seen", "false");
    await expect
      .poll(async () => (await audio(app)).suspendedAt)
      .toBeGreaterThanOrEqual(at);
    const frozen = await audio(app);
    expect(frozen.state).toBe("suspended");
    expect(frozen.intervals).toBe(0);
    expect(frozen.suspendedAt - at).toBeLessThanOrEqual(250);
    expect(frozen.time - before.time).toBeLessThanOrEqual(0.25);
    const count = (await pitches(app)).length;
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const restored = await visibility(page, cause, false, "castlesiege");
    expect(restored.before).toMatchObject({
      time: frozen.time,
      notes: frozen.notes,
      resumes: frozen.resumes,
    });
    await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
    await expect
      .poll(async () => (await pitches(app)).length)
      .toBeGreaterThan(count + 3);
    const notes = await pitches(app);
    expect(notes).toEqual(
      score(won ? "victory" : "theme").slice(0, notes.length),
    );
    expect((await audio(app)).time).toBeGreaterThan(frozen.time);
    await keyMenu(app, "Options", "Music");
    expect((await audio(app)).intervals).toBe(0);
    const stopped = await visibility(page, cause, true, "castlesiege");
    await expect
      .poll(async () => (await audio(app)).suspendedAt)
      .toBeGreaterThanOrEqual(stopped.at);
    const silent = await audio(app);
    await visibility(page, cause, false, "castlesiege");
    await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
    expect(await audio(app)).toMatchObject({
      state: "suspended",
      time: silent.time,
      notes: silent.notes,
      resumes: silent.resumes,
      intervals: 0,
    });
  });

// castlesiege-sheet.spec.ts 002 R10 pending playback. Delay the body until after visibility or Music changes.
for (const stop of [false, true]) {
  test(`R6.a a late theme ${stop ? "cannot undo Music off" : "waits until the window is seen"}`, async ({
    page,
  }) => {
    await needsAudio(page);
    await audioProbe(page);
    const app = await launch(page);
    await app.locator("html").evaluate(() => {
      const text = Response.prototype.text;
      Response.prototype.text = async function () {
        const result = await text.call(this);
        if (!this.url.endsWith(".trk")) return result;
        document.body.dataset.song = "requested";
        await new Promise<void>((resolve) =>
          document.addEventListener("release", () => resolve(), { once: true }),
        );
        requestAnimationFrame(() => (document.body.dataset.loaded = "yes"));
        return result;
      };
    });
    await keyMenu(app, "Options", "Music");
    await expect(app.locator("body")).toHaveAttribute("data-song", "requested");
    if (stop) await keyMenu(app, "Options", "Music");
    else await visibility(page, "pan", true, "castlesiege");
    await expect(app.locator("html")).toHaveAttribute(
      "data-seen",
      String(stop),
    );
    await app
      .locator("body")
      .evaluate(() => document.dispatchEvent(new Event("release")));
    await expect(app.locator("body")).toHaveAttribute("data-loaded", "yes");
    expect(await audio(app)).toMatchObject({
      contexts: 0,
      notes: 0,
      intervals: 0,
    });
    if (!stop) {
      await visibility(page, "pan", false, "castlesiege");
      await expect.poll(async () => (await audio(app)).peak).toBeGreaterThan(0);
    }
  });
}
