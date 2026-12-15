import { readFileSync } from "node:fs";
import { readFile as bytes } from "node:fs/promises";
import type { Download, FrameLocator, Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

type App = Page | FrameLocator;
const demo = readFileSync("site/apps/music/demo.trk", "utf8");
const song = JSON.parse(demo) as {
  bpm: number;
  order: number[];
  patterns: { rows: string[] }[];
};
const demoAsset = /\/assets\/demo-[\w-]+\.trk$/;
const win = (p: Page) => p.locator('[data-win="music"]');
const frame = (p: Page) => win(p).locator("iframe");
const bar = (p: Page) => win(p).locator(".bar .t");
const start = (p: Page) =>
  win(p).getByRole("button", { name: /^(Tap to )?start Music$/i });
const button = (a: App, name: string) =>
  a.getByRole("button", { name, exact: true });
const grid = (a: App) => a.getByRole("grid");
const dialog = (a: App) => a.getByRole("dialog");
const item = (a: App, name: string) =>
  a.getByRole("menu").getByText(name, { exact: true });
const cell = (a: App, row = 0, ch = 0) =>
  a.locator(`.trk-row[data-r="${row}"] [data-c="${ch}"]`);
const field = (a: App, name: string) =>
  a.locator(".trk-field", { hasText: name });
const bpm = (a: App) => field(a, "BPM").locator(".stepper-value");
const row = (a: App) =>
  a
    .locator(".trk-row")
    .evaluateAll((rows) =>
      rows.findIndex((el) => el.classList.contains("play")),
    );

async function direct(page: Page) {
  await page.goto("/apps/music/");
  await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
  await expect(page.locator("html")).toHaveAttribute("data-seen", "true");
  await expect(page).toHaveTitle("Music - demo.trk");
  await page.evaluate(() => document.fonts.ready);
}

async function launch(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('[data-go="music"]').click();
  return frame(page).contentFrame();
}

async function ready(page: Page) {
  const app = await launch(page);
  await expect(bar(page)).toHaveText("Music - demo.trk");
  await expect(grid(app)).toBeFocused();
  await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
  return app;
}

async function menu(page: Page, header: string, command: string) {
  await button(page, header).click();
  await item(page, command).click();
}

// The scaled frame can put a menu beyond a phone's edge. The pointer may have marked a row already.
async function file(app: FrameLocator, command: string) {
  await button(app, "File").press("ArrowDown");
  const popup = app.getByRole("menu");
  const active = popup.locator(".active .menu-label");
  await expect(async () => {
    await popup.press("ArrowDown");
    await expect(active).toHaveText(command, { timeout: 50 });
  }).toPass({ intervals: [0], timeout: 5000 });
  await popup.press("Enter");
}

function track(name: string, text = demo) {
  return {
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(text),
  };
}

async function open(page: Page, name: string, text = demo) {
  const pending = page.waitForEvent("filechooser");
  await menu(page, "File", "Open…");
  const picker = await pending;
  expect(await picker.element().getAttribute("accept")).toBe(".trk");
  await picker.setFiles(track(name, text));
}

async function holdDemo(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const requested = page.waitForRequest(demoAsset);
  await page.route(demoAsset, async (route) => {
    await gate;
    await route.continue();
  });
  return { release, requested };
}

// quick-tools-music.spec.ts R6.a demo read held, D2 instrument panel and labels.
// quick-tools.spec.ts R1, R2.a and R11.a title, size, Quick tools focus.
test("R2.b R4.a the still waits for the real demo, then the grid plays its first pattern", async ({
  page,
  browserName,
}) => {
  await needsAudio(page);
  await audioProbe(page);
  const { release, requested } = await holdDemo(page);
  const app = await launch(page);
  const request = await requested;
  expect(new URL(request.url()).origin).toBe(new URL(page.url()).origin);
  await expect(win(page).getByRole("status")).toHaveText("Loading…");
  await expect(win(page).locator("picture img")).toBeVisible();
  await expect(app.locator("html")).toHaveAttribute("data-state", "starting");
  await expect(app.locator(".trk-transport button").first()).toBeDisabled();
  await expect(bar(page)).toHaveText("Music - untitled");
  release();
  await expect(grid(app)).toBeFocused();
  await expect(win(page).locator("picture img")).toBeHidden();
  await expect(bar(page)).toHaveText("Music - demo.trk");
  expect(
    (await (await request.response())!.body()).equals(Buffer.from(demo)),
  ).toBe(true);
  await expect(bpm(app)).toHaveText(String(song.bpm));
  await expect(app.locator(".trk-row .n")).toHaveText(
    song.patterns[song.order[0]].rows.flatMap((line) =>
      line.split(" | ").map((c) => c.slice(0, 3)),
    ),
  );
  const size = await app.locator(".trk").evaluate(async (root) => {
    await document.fonts.ready;
    const side = root.querySelector(".trk-side")!;
    const over = [...root.querySelectorAll("button")].filter(
      (b) => b.textContent?.trim() && b.scrollWidth > b.clientWidth,
    );
    return [
      root.clientWidth,
      root.clientHeight,
      side.scrollWidth > side.clientWidth,
      ...over.map((b) => b.textContent),
    ];
  });
  expect(size).toEqual([552, 284, false]);
  await expect(app.locator(".trk-transport .icon")).toHaveCount(4);
  for (const icon of await app.locator(".trk-transport .icon").all())
    await expect(icon).toHaveCSS("background-image", /url\(/);
  expect((await audio(app)).contexts).toBe(0);
  await button(app, "Play").press("Enter");
  await expect
    .poll(() => row(app), { timeout: 1000, intervals: [20, 50] })
    .toBeGreaterThan(0);
  // 004 R6.a measures samples in Chromium. All browsers must advance the row.
  if (browserName === "chromium")
    await expect.poll(async () => (await audio(app)).peak).toBeGreaterThan(0);
});

// quick-tools-music.spec.ts R6 rejected demo then New, invalid demo then Open.
for (const fault of ["failed", "invalid"])
  test(`R4.a a ${fault} demo shows an error and leaves a usable editor`, async ({
    page,
    errors,
  }) => {
    await page.route(demoAsset, (route) =>
      route.fulfill({
        status: fault === "failed" ? 503 : 200,
        body: "not a song",
      }),
    );
    const app = await launch(page);
    await expect(win(page).locator(".demo-ready")).toBeAttached();
    await expect(dialog(app)).toContainText(
      "Could not open /home/guest/Music/demo.trk",
    );
    if (fault === "invalid")
      await expect(dialog(app)).toContainText("not valid JSON");
    await button(app, "OK").press("Enter");
    for (const label of ["Play", "Play Pattern"])
      await expect(button(app, label)).toBeDisabled();
    await button(app, "Song").press("ArrowDown");
    await expect(app.locator(".menu-item.disabled .menu-label")).toHaveText([
      "Play / Stop",
      "Play Pattern",
    ]);
    await page.keyboard.press("Escape");
    if (fault === "failed") {
      await file(app, "New");
      await expect(bar(page)).toHaveText("Music - untitled");
      for (const err of errors.slice())
        if (/^console: .*status of 503/.test(err))
          errors.splice(errors.indexOf(err), 1);
    } else {
      const picker = page.waitForEvent("filechooser");
      await file(app, "Open…");
      await (await picker).setFiles(track("fixed.trk"));
      await expect(bar(page)).toHaveText("Music - fixed.trk");
    }
    await expect(button(app, "Play Pattern")).toBeEnabled();
    if (!(await hasAudio(page))) return;
    await button(app, "Play").press("Enter");
    await expect.poll(() => row(app)).toBeGreaterThan(0);
  });

// quick-tools-music.spec.ts R6 held demo then New and a note, held demo then Open.
// Only the direct page allows input during startup.
for (const action of ["New", "Open"])
  test(`R4.a a late demo respects ${action} on the direct page`, async ({
    page,
  }) => {
    const { release, requested } = await holdDemo(page);
    await page.goto("/apps/music/");
    await requested;
    if (action === "New") {
      await menu(page, "File", "New");
      await grid(page).press("z");
    } else await open(page, "mine.trk", JSON.stringify({ ...song, bpm: 99 }));
    const title = action === "New" ? "Music - untitled *" : "Music - mine.trk";
    await expect(page).toHaveTitle(title);
    release();
    await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
    await expect(page).toHaveTitle(title);
    await expect(bpm(page)).toHaveText(action === "New" ? "125" : "99");
    await expect(cell(page).locator(".n")).toHaveText(
      action === "New" ? "C-4" : "---",
    );
    await expect(dialog(page)).toHaveCount(0);
  });

// quick-tools.spec.ts R8.a R3 retained menus and About after a menu rebuild.
const menus = {
  File: [
    "New",
    "Open…Ctrl+O",
    "SaveCtrl+S",
    "Save As…",
    "Export WAV…",
    "Close",
  ],
  Edit: ["UndoCtrl+Z", "CutCtrl+X", "CopyCtrl+C", "PasteCtrl+V", "ClearDel"],
  Song: [
    "Play / StopSpace",
    "Play Pattern",
    "Loop",
    "Pattern length",
    "Add pattern",
    "Duplicate pattern",
    "Remove pattern",
    "Set loop point here",
    "Instruments…",
  ],
  Help: ["About Music"],
};
test("R1.a R2.b desktop controls, menus, tempo, octaves, Loop and About", async ({
  page,
}) => {
  await direct(page);
  expect(
    await page.evaluate(() => {
      const outside = [
        ...document.querySelectorAll("button,input,[role=slider],.trk-grid"),
      ].filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          !r.width ||
          !r.height ||
          r.left < -1 ||
          r.right > innerWidth + 1 ||
          r.top < -1 ||
          r.bottom > innerHeight + 1
        );
      });
      return [
        document.documentElement.scrollWidth > innerWidth,
        ...outside.map((el) => el.outerHTML),
      ];
    }),
  ).toEqual([false]);
  await expect(page.locator(".menubar-item")).toHaveText(Object.keys(menus));
  for (const [header, names] of Object.entries(menus)) {
    await button(page, header).click();
    await expect(page.getByRole("menuitem")).toHaveText(names);
    if (header === "Edit")
      await expect(page.locator(".menu-item.disabled .menu-label")).toHaveText([
        "Undo",
        "Paste",
      ]);
    await page.keyboard.press("Escape");
  }
  await button(page, "Loop").click();
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "false");
  await menu(page, "Song", "Loop");
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Help").click();
  await expect(page.getByRole("menuitem")).toHaveText(["About Music"]);
  await item(page, "About Music").click();
  await expect(dialog(page)).toContainText("Music 1.0.0");
  await expect(dialog(page)).toContainText("pid 1");
  await button(page, "OK").click();
  await field(page, "BPM").getByLabel("up", { exact: true }).click();
  await expect(bpm(page)).toHaveText("127");
  await field(page, "BPM").getByLabel("down", { exact: true }).click();
  for (const [value, expected] of [
    ["301", "126"],
    ["40", "40"],
    ["300", "300"],
  ]) {
    await bpm(page).click();
    const input = dialog(page).locator("input");
    await expect(input).toBeFocused();
    await input.fill(value);
    await input.press("Enter");
    await expect(bpm(page)).toHaveText(expected);
  }
  const octave = field(page, "Octave").locator(".stepper-value");
  await octave.press("ArrowUp");
  await expect(page.locator(".trk-pianorow .mono")).toHaveText(["C-5", "B-6"]);
  await octave.press("ArrowDown");
  await expect(octave).toHaveText("4");
  await grid(page).press("[");
  await expect(octave).toHaveText("3");
  await grid(page).press("]");
  await expect(octave).toHaveText("4");
});

// Editor controls from src/apps/tracker/main.ts gridKey, enterHex and enterNote.
test("R2.b grid navigation, QWERTY and piano, note off, hex fields and Backspace", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "File", "New");
  const keys = async (...keys: string[]) => {
    for (const key of keys) await grid(page).press(key);
  };
  const cursor = async (r: number, ch: number, col: number) =>
    expect(cell(page, r, ch).locator(".at")).toHaveAttribute(
      "data-k",
      String(col),
    );
  await keys("ArrowUp", "ArrowLeft");
  await cursor(15, 3, 5);
  await keys("ArrowDown", "ArrowRight", "PageDown");
  await cursor(4, 0, 0);
  await keys("End", "PageUp");
  await cursor(11, 0, 0);
  await keys("Home", "z", "s", "q", "2", "1");
  await expect(page.locator('.trk-row [data-c="0"] .n')).toHaveText([
    "C-4",
    "C#4",
    "C-5",
    "C#5",
    "===",
    ...Array(11).fill("---"),
  ]);
  await clickBottom(page, button(page, "key 0"));
  await button(page, "key 13").click();
  await button(page, "Off").click();
  await expect(cell(page, 5).locator(".n")).toHaveText("C-4");
  await expect(cell(page, 6).locator(".n")).toHaveText("C#5");
  await expect(cell(page, 7).locator(".n")).toHaveText("===");
  await keys("Home", "ArrowRight", "8");
  await cursor(0, 0, 1);
  await keys("7", "ArrowUp", "ArrowRight", "f", "ArrowUp", "ArrowRight", "3");
  await cursor(0, 0, 3);
  for (const code of ["047", "108", "208", "444", "a02"]) await keys(...code);
  await expect(cell(page).locator(".i")).toHaveText("7");
  await expect(cell(page).locator(".v")).toHaveText("F");
  for (const [r, fx] of ["047", "108", "208", "444", "A02"].entries())
    await expect(cell(page, r).locator(".f")).toHaveText([...fx]);
  await keys("Home", "Backspace");
  await expect(cell(page)).toHaveText("C-47F000");
  await keys(
    "ArrowLeft",
    "Backspace",
    "ArrowLeft",
    "Backspace",
    "ArrowLeft",
    "Backspace",
  );
  await expect(cell(page)).toHaveText("-----000");
});

// src/apps/tracker/main.ts buildMenu, selectedRows and the pattern context menu.
test("R2.b Ctrl shortcuts, Edit and right-click keep a selection in one channel", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "File", "New");
  await grid(page).press("z");
  await grid(page).press("x");
  await grid(page).press("Home");
  await grid(page).press("Shift+ArrowDown");
  await expect(page.locator(".sel .n")).toHaveText(["C-4", "D-4"]);
  await page.keyboard.press("Control+c");
  await cell(page, 2, 1).locator(".n").click();
  await page.keyboard.press("Control+v");
  await expect(cell(page, 2, 1).locator(".n")).toHaveText("C-4");
  await expect(cell(page, 3, 1).locator(".n")).toHaveText("D-4");
  await cell(page).locator(".n").click();
  await grid(page).press("Shift+ArrowDown");
  await page.keyboard.press("Delete");
  await expect(page.locator(".sel .n")).toHaveText(["---", "---"]);
  await page.keyboard.press("Control+z");
  const notes = page.locator('.trk-row [data-c="0"] .n:not(.z)');
  await expect(notes).toHaveText(["C-4", "D-4"]);
  await page.keyboard.press("Control+x");
  await expect(notes).toHaveText("C-4");
  await page.keyboard.press("Control+v");
  await expect(notes).toHaveText(["C-4", "D-4"]);
  for (const via of ["Edit", "context"]) {
    const choose = async (command: string) => {
      if (via === "Edit") return menu(page, "Edit", command);
      await cell(page).locator(".n").click({ button: "right" });
      await expect(page.getByRole("menuitem")).toHaveText([
        "Cut",
        "Copy",
        "Paste",
        "Clear",
      ]);
      await item(page, command).click();
    };
    // Replace the previous clipboard so a broken Copy or Cut cannot pass.
    await cell(page, 3).locator(".n").click();
    await grid(page).press("Control+c");
    await cell(page).locator(".n").click();
    await cell(page, 1)
      .locator(".n")
      .click({ modifiers: ["Shift"] });
    await expect(page.locator(".sel")).toHaveCount(2);
    await choose("Copy");
    await choose("Clear");
    await expect(notes).toHaveCount(0);
    await choose("Paste");
    await expect(notes).toHaveText(["C-4", "D-4"]);
    await cell(page, 3).locator(".n").click();
    await grid(page).press("Control+c");
    await cell(page).locator(".n").click();
    await grid(page).press("Shift+ArrowDown");
    await choose("Cut");
    await expect(notes).toHaveCount(0);
    await choose("Paste");
    await expect(notes).toHaveText(["C-4", "D-4"]);
    await menu(page, "Edit", "Undo");
    await expect(notes).toHaveCount(0);
    await grid(page).press("Control+v");
    await expect(notes).toHaveText(["C-4", "D-4"]);
  }
});

// src/apps/tracker/main.ts orderMenu and Song pattern commands.
test("R2.b edit patterns, reorder, insert, duplicate, delete and move the loop point", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "File", "New");
  await grid(page).press("z");
  const order = page.getByRole("option");
  const songMenu = (label: string) => menu(page, "Song", label);
  const context = async (i: number, label: string) => {
    await order.nth(i).click({ button: "right" });
    await expect(page.getByRole("menuitem")).toHaveText([
      "Insert after",
      "Duplicate",
      "Delete",
      "Set loop point",
    ]);
    await item(page, label).click();
  };
  for (const length of [32, 16]) {
    await menu(page, "Song", "Pattern length");
    await expect(
      page.locator(".menu").last().locator(".menu-label"),
    ).toHaveText(["16 rows", "32 rows"]);
    await expect(
      page.locator(".menu").last().locator(".menu-item:has(.check)"),
    ).toHaveText(length === 32 ? "16 rows" : "32 rows");
    await item(page, length + " rows").click();
    await expect(page.locator(".trk-row")).toHaveCount(length);
  }
  await songMenu("Duplicate pattern");
  await expect(order).toHaveText(["00", "01"]);
  await expect(cell(page).locator(".n")).toHaveText("C-4");
  await songMenu("Add pattern");
  await expect(order).toHaveText(["00", "01", "02"]);
  await expect(cell(page).locator(".n")).toHaveText("---");
  const pattern = field(page, "Pattern");
  await pattern.getByLabel("down", { exact: true }).click();
  await expect(pattern.locator(".stepper-value")).toHaveText("01");
  await pattern.getByLabel("up", { exact: true }).click();
  await expect(pattern.locator(".stepper-value")).toHaveText("02");
  await button(page, "Move up").click();
  await expect(order).toHaveText(["00", "02", "01"]);
  await button(page, "Move down").click();
  await expect(order).toHaveText(["00", "01", "02"]);
  await songMenu("Remove pattern");
  await expect(order).toHaveText(["00", "01"]);
  await order.first().click();
  await button(page, "Add").click();
  await expect(order).toHaveText(["00", "00", "01"]);
  await button(page, "Del").click();
  await expect(order).toHaveText(["00", "01"]);
  await songMenu("Set loop point here");
  await expect(order.nth(1)).toHaveClass(/\bloop\b/);
  await context(0, "Set loop point");
  await expect(order.first()).toHaveClass(/\bloop\b/);
  await context(0, "Insert after");
  await expect(order).toHaveText(["00", "01", "01"]);
  await context(0, "Duplicate");
  await expect(order).toHaveText(["00", "02", "01", "01"]);
  await context(2, "Delete");
  await expect(order).toHaveText(["00", "02", "01"]);
});

// src/apps/tracker/parts.ts instrumentPanel and the Song > Instruments… sheet.
test("R2.b instrument slots, name, duty, noise, ADSR and pitch sweep reach the song", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "File", "New");
  await menu(page, "Song", "Instruments…");
  const sheet = page.locator(".trk-sheet");
  await expect(sheet).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await sheet.locator(".trk-slots button").nth(i).click();
    await expect(sheet.locator(".trk-inst-title")).toHaveText(
      "Instrument " + i,
    );
  }
  const name = page.getByLabel("Instrument name");
  await name.fill("Pulse");
  await name.press("Space");
  await name.press("a");
  await name.press("Tab");
  for (const label of ["50", "25", "12.5", "White", "Periodic"]) {
    await button(page, label).click();
    await expect(button(page, label)).toHaveClass(/\bon\b/);
  }
  for (const [i, label] of ["A", "D", "S", "R"].entries()) {
    const track = page.getByRole("slider", { name: label, exact: true });
    await clickBottom(page, track);
    await track.press("ArrowDown");
    for (let n = 0; n <= i; n++) await track.press("ArrowUp");
    await expect(track).toHaveAttribute("aria-valuenow", String(i + 1));
  }
  const sweep = page.getByRole("slider", { name: "Pitch sweep" });
  await sweep.press("ArrowRight");
  await expect(sheet.locator(".trk-sweep-value")).toHaveText("+1");
  await button(page, "Done").click();
  await expect(page.locator(".trk-side .trk-vs-value")).toHaveText([
    "1",
    "2",
    "3",
    "4",
  ]);
  await menu(page, "Song", "Instruments…");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press("z");
  await expect(cell(page).locator(".i")).toHaveText("7");
  const download = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  await answer(page, "untitled.trk");
  const data = JSON.parse(
    (await downloaded(download, "untitled.trk")).toString(),
  );
  expect(data.instruments[7]).toEqual({
    name: "Pulse a",
    duty: 12.5,
    noise: "periodic",
    attack: 1,
    decay: 2,
    sustain: 3,
    release: 4,
    sweep: 1,
  });
});

// Aim below the black piano keys or near the bottom of a scaled slider.
async function clickBottom(page: Page, el: Locator) {
  await el.scrollIntoViewIfNeeded();
  const b = (await el.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height - 2);
}

// quick-tools-music.spec.ts R6.a analyser and rejected resume. No app test hooks.
interface AudioReading {
  contexts: number;
  state?: AudioContextState;
  time: number;
  suspendedAt: number;
  resumes: number;
  notes: number;
  frames: number;
  intervals: number;
  peak: number;
  row: number;
}
declare global {
  interface Window {
    readMusic(): AudioReading;
    releaseResume(): Promise<void>;
  }
}

async function audioProbe(
  page: Page,
  first: "normal" | "reject" | "suspended" | "held" = "normal",
) {
  await page.addInitScript((first) => {
    const made: AudioContext[] = [];
    let resumes = 0,
      notes = 0,
      suspendedAt = 0;
    let tap: AnalyserNode | undefined;
    const frames = new Set<number>(),
      intervals = new Set<number>();
    const request = window.requestAnimationFrame.bind(window),
      cancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => {
      const id = request((time) => {
        frames.delete(id);
        fn(time);
      });
      frames.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      frames.delete(id);
      cancel(id);
    };
    const interval = window.setInterval.bind(window),
      clear = window.clearInterval.bind(window);
    window.setInterval = ((
      fn: TimerHandler,
      ms?: number,
      ...args: unknown[]
    ) => {
      const id = interval(fn, ms, ...args);
      intervals.add(id);
      return id;
    }) as typeof window.setInterval;
    window.clearInterval = (id) => {
      if (typeof id === "number") intervals.delete(id);
      clear(id);
    };
    let hold = first !== "normal";
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (
      this: AudioNode,
      ...args: unknown[]
    ) {
      const ctx = made[0];
      if (ctx && args[0] === ctx.destination) {
        tap = ctx.createAnalyser();
        tap.fftSize = 2048;
        Reflect.apply(connect, this, [tap]);
      }
      return Reflect.apply(connect, this, args);
    } as typeof connect;
    window.AudioContext = class extends AudioContext {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        made.push(this);
        this.addEventListener("statechange", () => {
          if (this.state === "suspended") suspendedAt = Date.now();
        });
        if (hold) void super.suspend();
      }
      get state() {
        return hold ? ("suspended" as const) : super.state;
      }
      async resume() {
        if (++resumes === 1) {
          if (first === "reject")
            throw new DOMException("refused", "NotAllowedError");
          if (first === "suspended") return;
          if (first === "held")
            return new Promise<void>((resolve, reject) => {
              window.releaseResume = () => {
                hold = false;
                return super.resume().then(resolve, reject);
              };
            });
        }
        hold = false;
        await super.resume();
      }
      createOscillator() {
        notes++;
        return super.createOscillator();
      }
      createBufferSource() {
        notes++;
        return super.createBufferSource();
      }
    };
    window.readMusic = () => {
      const ctx = made[0];
      const buf = new Float32Array(2048);
      tap?.getFloatTimeDomainData(buf);
      return {
        contexts: made.length,
        state: ctx?.state,
        time: ctx?.currentTime ?? 0,
        suspendedAt,
        resumes,
        notes,
        frames: frames.size,
        intervals: intervals.size,
        peak: buf.reduce((n, v) => Math.max(n, Math.abs(v)), 0),
        row: Number(
          document.querySelector<HTMLElement>(".trk-row.play")?.dataset.r ?? -1,
        ),
      };
    };
  }, first);
}

const hasAudio = (page: Page) => page.evaluate(() => "AudioContext" in window);

// Playwright's WebKit for Windows has no Web Audio. Real Safari needs a check by hand.
async function needsAudio(page: Page) {
  test.skip(!(await hasAudio(page)), "This browser build has no Web Audio");
}

const audio = (a: App) => a.locator("html").evaluate(() => window.readMusic());

// R6.a measure in the page, from the wheel, visibility event or Expand press.
// apps-frame.spec.ts R4/R5 uses the same sheet inputs and hidden property.
type Cause = "pan" | "tab" | "expand" | "direct";
function visibility(page: Page, cause: Cause, hide: boolean) {
  return page.evaluate(
    ({ cause, hide }) => {
      const w =
        document.querySelector<HTMLIFrameElement>('[data-win="music"] iframe')
          ?.contentWindow ?? window;
      const before = w.readMusic();
      const at = Date.now();
      if (cause === "pan")
        document
          .getElementById("vp")!
          .dispatchEvent(
            new WheelEvent("wheel", { deltaX: hide ? 3000 : -3000 }),
          );
      else if (cause === "expand")
        document
          .querySelector<HTMLButtonElement>('[data-win="castlewars"] .expand')!
          .click();
      else {
        Object.defineProperty(document, "hidden", {
          value: hide,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }
      return { at, before };
    },
    { cause, hide },
  );
}

for (const cause of ["pan", "tab", "expand", "direct"] as const)
  test(`R6.a ${cause} freezes the same clock and row, resumes once and respects Stop`, async ({
    page,
  }) => {
    await needsAudio(page);
    await audioProbe(page);
    if (cause === "direct") await direct(page);
    const app = cause === "direct" ? page : await ready(page);
    await button(app, "Play").press("Enter");
    await expect
      .poll(() => row(app), { intervals: [50, 100] })
      .toBeGreaterThanOrEqual(4);
    const { at, before } = await visibility(page, cause, true);
    expect(before.state).toBe("running");
    expect(before.frames).toBeGreaterThan(0);
    expect(before.intervals).toBeGreaterThan(0);
    expect(before.notes).toBeGreaterThan(0);
    if (cause === "pan") await expect(win(page)).not.toBeInViewport();
    if (cause === "expand")
      await expect(page.locator('[data-win="castlewars"]')).toHaveAttribute(
        "role",
        "dialog",
      );
    const html = app.locator("html");
    await expect(html).toHaveAttribute("data-seen", "false");
    await expect
      .poll(async () => (await audio(app)).suspendedAt)
      .toBeGreaterThanOrEqual(at);
    const frozen = await audio(app);
    expect(frozen.suspendedAt - at).toBeLessThanOrEqual(250);
    expect(frozen.time - before.time).toBeLessThanOrEqual(0.25);
    expect(frozen).toMatchObject({
      state: "suspended",
      frames: 0,
      intervals: 0,
      contexts: 1,
    });
    await expect(app.locator(".trk-grid")).toHaveCSS(
      "animation-play-state",
      "paused",
    );
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const restored = await visibility(page, cause, false);
    expect(restored.before).toMatchObject({
      time: frozen.time,
      row: frozen.row,
      notes: frozen.notes,
      resumes: frozen.resumes,
    });
    await expect(html).toHaveAttribute("data-seen", "true");
    await expect(grid(app)).toHaveCSS("animation-play-state", "running");
    await expect
      .poll(async () => (await audio(app)).time)
      .toBeGreaterThan(frozen.time);
    await expect.poll(() => row(app), { intervals: [30] }).not.toBe(frozen.row);
    const next = await audio(app);
    expect(next).toMatchObject({ state: "running", contexts: 1, intervals: 1 });
    expect(next.time).toBeGreaterThan(before.time);
    await expect
      .poll(async () => (await audio(app)).notes)
      .toBeGreaterThan(frozen.notes);
    // Compare song time to the actual audio clock. A restart at row zero fails.
    const expected = before.row + ((next.time - before.time) * song.bpm) / 15;
    expect(Math.abs(next.row - expected)).toBeLessThan(2);
    await button(app, "Stop").press("Enter");
    await expect(app.locator(".trk-row.play")).toHaveCount(0);
    const stopAt = await visibility(page, cause, true);
    await expect
      .poll(async () => (await audio(app)).suspendedAt)
      .toBeGreaterThanOrEqual(stopAt.at);
    const stopped = await audio(app);
    await visibility(page, cause, false);
    await expect(html).toHaveAttribute("data-seen", "true");
    await expect(grid(app)).toHaveCSS("animation-play-state", "running");
    expect(await audio(app)).toMatchObject({
      state: "suspended",
      time: stopped.time,
      resumes: stopped.resumes,
      notes: stopped.notes,
      row: -1,
      frames: 0,
      intervals: 0,
    });
  });

test("R6.a pan during demo load, hidden Play and note preview stay silent until seen", async ({
  page,
}) => {
  await needsAudio(page);
  await audioProbe(page);
  const { release, requested } = await holdDemo(page);
  const app = await launch(page);
  await requested;
  await visibility(page, "pan", true);
  await expect(win(page)).not.toBeInViewport();
  release();
  await expect(win(page).locator(".demo-ready")).toBeAttached();
  await expect(app.locator("html")).toHaveAttribute("data-seen", "false");
  await app.locator(".trk-grid").dispatchEvent("keydown", { key: "z" });
  await expect(cell(app).locator(".n")).toHaveText("C-4");
  await app.locator(".trk-transport .btn").first().dispatchEvent("click");
  await expect(bar(page)).toHaveText("Music - demo.trk *");
  expect(await audio(app)).toMatchObject({
    contexts: 0,
    resumes: 0,
    notes: 0,
    frames: 0,
    intervals: 0,
  });
  await visibility(page, "pan", false);
  await expect.poll(() => row(app)).toBeGreaterThan(0);
  expect((await audio(app)).notes).toBeGreaterThan(0);
});

// quick-tools-music.spec.ts R6.a rejected resume, host-files.spec.ts R17 still suspended.
for (const fault of ["reject", "suspended", "held"] as const)
  test(`R6.a first resume ${fault}, no hidden notes and Play can retry`, async ({
    page,
  }) => {
    await needsAudio(page);
    await audioProbe(page, fault);
    await direct(page);
    const play = button(page, "Play");
    await play.click();
    await expect.poll(async () => (await audio(page)).resumes).toBe(1);
    await expect(play).toBeEnabled();
    expect(await audio(page)).toMatchObject({
      state: "suspended",
      notes: 0,
      intervals: 0,
    });
    if (fault !== "held") {
      await play.click();
      await expect.poll(() => row(page)).toBeGreaterThan(0);
      expect(await audio(page)).toMatchObject({ contexts: 1, resumes: 2 });
      return;
    }
    await visibility(page, "direct", true);
    await page.evaluate(() => window.releaseResume());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect.poll(async () => (await audio(page)).state).toBe("suspended");
    expect(await audio(page)).toMatchObject({
      notes: 0,
      resumes: 1,
      intervals: 0,
      frames: 0,
    });
    await visibility(page, "direct", false);
    await expect.poll(() => row(page)).toBeGreaterThan(0);
    expect(await audio(page)).toMatchObject({ contexts: 1, resumes: 2 });
  });

test("R2.b Play Pattern, Space, Song commands and non-looping playback end", async ({
  page,
}) => {
  await needsAudio(page);
  await direct(page);
  await button(page, "Play Pattern").click();
  await expect.poll(() => row(page)).toBeGreaterThan(0);
  await expect(button(page, "Play Pattern")).toHaveClass(/\bon\b/);
  await grid(page).press("Space");
  await expect.poll(() => row(page)).toBe(-1);
  await grid(page).press("Space");
  await expect.poll(() => row(page)).toBeGreaterThan(0);
  await menu(page, "Song", "Play / Stop");
  await expect.poll(() => row(page)).toBe(-1);
  await menu(page, "Song", "Play / Stop");
  await expect.poll(() => row(page)).toBeGreaterThan(0);
  await button(page, "Stop").click();
  await menu(page, "File", "New");
  await button(page, "Loop").click();
  await menu(page, "Song", "Play Pattern");
  await expect.poll(() => row(page)).toBeGreaterThan(0);
  await expect(button(page, "Play Pattern")).not.toHaveClass(/\bon\b/);
  expect(await row(page)).toBe(-1);
});

// src/apps/tracker/main.ts play, follow and orderMenu.
test("R2.b Play follows the order and loop point, Play Pattern repeats one pattern", async ({
  page,
}) => {
  await needsAudio(page);
  await direct(page);
  const short = {
    ...song,
    bpm: 300,
    order: [0, 1, 2],
    loop: 1,
    patterns: song.patterns.map((p) => ({ rows: p.rows.slice(0, 16) })),
  };
  await open(page, "short.trk", JSON.stringify(short));
  await expect(page).toHaveTitle("Music - short.trk");
  await page.getByRole("option").nth(2).click();
  const selected = page.locator(".trk-entry.on");
  await button(page, "Play").click();
  await expect.poll(() => row(page), { intervals: [30] }).toBeGreaterThan(0);
  expect(await selected.textContent()).toBe("02");
  await expect
    .poll(() => selected.textContent(), { intervals: [30] })
    .not.toBe("02");
  expect(await selected.textContent()).toBe("01");
  await button(page, "Stop").click();
  await page.getByRole("option").nth(2).click();
  await button(page, "Play Pattern").click();
  await expect.poll(() => row(page), { intervals: [30] }).toBeGreaterThan(9);
  await expect.poll(() => row(page), { intervals: [30] }).toBeLessThan(6);
  expect(await selected.textContent()).toBe("02");
  await expect(button(page, "Play Pattern")).toHaveClass(/\bon\b/);
});

async function answer(app: App, initial: string, name?: string) {
  const input = dialog(app).locator("input");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(initial);
  if (name !== undefined) await input.fill(name);
  await input.press("Enter");
}

async function downloaded(pending: Promise<Download>, name: string) {
  const file = await pending;
  expect(file.suggestedFilename()).toBe(name);
  return bytes(await file.path());
}

async function blockAutomatic(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener("click", (ev) => {
      if (
        !ev.isTrusted &&
        ev.target instanceof HTMLAnchorElement &&
        ev.target.download
      )
        ev.preventDefault();
    });
  });
  const names: string[] = [];
  page.on("download", (d) => names.push(d.suggestedFilename()));
  return names;
}

const edited = demo
  .replaceAll("\r\n", "\n")
  .replace("--- -- 000", "C-4 0- 000");

// quick-tools-music.spec.ts R7.a edited demo, Save, Open, Save As.
// host-files.spec.ts R6.a later Save uses the new name.
test("R12.a Save round-trips the edited demo and Save As renames it", async ({
  page,
}) => {
  await direct(page);
  await grid(page).press("z");
  await expect(page).toHaveTitle("Music - demo.trk *");
  let pending = page.waitForEvent("download");
  await menu(page, "File", "Save");
  const data = await downloaded(pending, "demo.trk");
  expect(data.toString()).toBe(edited);
  await expect(page).toHaveTitle("Music - demo.trk");
  await menu(page, "File", "New");
  await expect(cell(page).locator(".n")).toHaveText("---");
  await open(page, "demo.trk", data.toString());
  await expect(cell(page).locator(".n")).toHaveText("C-4");
  await menu(page, "File", "Save As…");
  pending = page.waitForEvent("download");
  await answer(page, "demo.trk", "tune");
  expect((await downloaded(pending, "tune.trk")).toString()).toBe(edited);
  await grid(page).press("x");
  pending = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  expect((await downloaded(pending, "tune.trk")).toString()).toBe(
    edited.replace("C-4 0-", "D-4 0-"),
  );
  await expect(page).toHaveTitle("Music - tune.trk");
});

// host-files.spec.ts R6.b canceled picker, quick-tools-notes.spec.ts R9 size limit, notes.spec.ts R12.a dirty Open.
test("R12.a canceled dirty Open, picker cancel, invalid .trk and files at the memory limit", async ({
  page,
}) => {
  await direct(page);
  await grid(page).press("z");
  let calls = 0;
  page.on("filechooser", () => calls++);
  await page.keyboard.press("Control+o");
  await expect(dialog(page)).toContainText("Save this song first?");
  await button(page, "Cancel").click();
  expect(calls).toBe(0);
  await menu(page, "File", "Open…");
  let pending = page.waitForEvent("filechooser");
  await button(page, "Don't save").click();
  await (await pending).setFiles([]);
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await expect(dialog(page)).toHaveCount(0);
  await expect(page).toHaveTitle("Music - demo.trk *");
  await expect(cell(page).locator(".n")).toHaveText("C-4");
  const limit = 8 * 1024 * 1024;
  for (const [text, error] of [
    ["bad", "not valid JSON"],
    [demo.padEnd(limit + 1), "File too large"],
  ]) {
    await page.keyboard.press("Control+o");
    pending = page.waitForEvent("filechooser");
    await button(page, "Don't save").click();
    await (await pending).setFiles(track("bad.trk", text));
    await expect(dialog(page)).toContainText(error);
    await button(page, "OK").click();
    await expect(cell(page).locator(".n")).toHaveText("C-4");
    await expect(page).toHaveTitle("Music - demo.trk *");
  }
  await page.keyboard.press("Control+o");
  const save = page.waitForEvent("download");
  pending = page.waitForEvent("filechooser");
  await button(page, "Save").click();
  await (await pending).setFiles(track("full.trk", demo.padEnd(limit)));
  expect((await downloaded(save, "demo.trk")).toString()).toBe(edited);
  await expect(page).toHaveTitle("Music - full.trk");
  await expect(cell(page).locator(".n")).toHaveText("---");
  expect(calls).toBe(4);
});

// quick-tools-music.spec.ts R13 Save with downloads blocked, host-files.spec.ts R6.c.
test("R12.a a blocked Save leaves the exact .trk bytes on Download", async ({
  page,
}) => {
  const names = await blockAutomatic(page);
  await direct(page);
  await grid(page).press("z");
  await page.keyboard.press("Control+s");
  const link = page.getByRole("link", { name: "Download demo.trk" });
  await expect(link).toBeVisible();
  expect(names).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.press("Enter");
  expect((await downloaded(pending, "demo.trk")).toString()).toBe(edited);
  expect(names).toEqual(["demo.trk"]);
  await button(page, "Dismiss download").click();
  await expect(link).toHaveCount(0);
});

async function checkWav(
  file: Promise<Download>,
  name: string,
  seconds: number,
) {
  const b = await downloaded(file, name);
  const tag = (at: number) => b.toString("latin1", at, at + 4);
  expect([tag(0), tag(8), tag(12), tag(36)]).toEqual([
    "RIFF",
    "WAVE",
    "fmt ",
    "data",
  ]);
  expect(b.readUInt32LE(4)).toBe(b.length - 8);
  expect(b.readUInt16LE(20)).toBe(1);
  expect(b.readUInt16LE(22)).toBe(1);
  expect(b.readUInt32LE(24)).toBe(44100);
  expect(b.readUInt16LE(34)).toBe(16);
  expect(b.readUInt32LE(40)).toBe(b.length - 44);
  expect(b.length).toBe(44 + 2 * Math.ceil((seconds + 0.5) * 44100));
  expect(b.subarray(44).some((v) => v !== 0)).toBe(true);
}
const seconds =
  (song.order.reduce((n, i) => n + song.patterns[i].rows.length, 0) * 15) /
  song.bpm;

declare global {
  interface Window {
    renders: number;
    automaticClicks: number;
    releaseRender(): void;
  }
}

async function holdRender(page: Page) {
  await page.addInitScript(() => {
    const start = OfflineAudioContext.prototype.startRendering;
    window.renders = 0;
    const gate = new Promise<void>(
      (resolve) => (window.releaseRender = resolve),
    );
    OfflineAudioContext.prototype.startRendering = async function () {
      window.renders++;
      await gate;
      return start.call(this);
    };
  });
}

// quick-tools-music.spec.ts R7.b cancel, duplicate export and one valid WAV.
test("R12.a Export WAV cancels or renders once and Download gives the demo PCM", async ({
  page,
}) => {
  await needsAudio(page);
  await holdRender(page);
  const names = await blockAutomatic(page);
  await direct(page);
  const exportWav = () => menu(page, "File", "Export WAV…");
  await exportWav();
  await expect(dialog(page).locator("input")).toHaveValue("demo.wav");
  await button(page, "Cancel").click();
  expect(await page.evaluate(() => window.renders)).toBe(0);
  await expect(page.getByRole("link")).toHaveCount(0);
  await exportWav();
  await answer(page, "demo.wav");
  await expect.poll(() => page.evaluate(() => window.renders)).toBe(1);
  await button(page, "File").click();
  const command = page.locator(".menu-item", { hasText: "Export WAV…" });
  await expect(command).toHaveClass(/disabled/);
  await command.click();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await page.evaluate(() => window.releaseRender());
  const link = page.getByRole("link", { name: "Download demo.wav" });
  await expect(link).toBeVisible({ timeout: 20_000 }); // the render time under load
  expect(names).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.click();
  await checkWav(pending, "demo.wav", seconds);
  await button(page, "File").click();
  await expect(command).toBeVisible();
  await expect(command).not.toHaveClass(/disabled/);
  expect(await page.evaluate(() => window.renders)).toBe(1);
  expect(names).toEqual(["demo.wav"]);
  await expect(page).toHaveTitle("Music - demo.trk");
});

// quick-tools-music.spec.ts R7 a song over 90 s is refused before rendering.
test("R2.b R12.a 96 seconds never reaches the renderer, 90 seconds exports", async ({
  page,
}) => {
  await needsAudio(page);
  const names = await blockAutomatic(page);
  await direct(page);
  await page.evaluate(() => {
    window.renders = 0;
    window.OfflineAudioContext = class extends OfflineAudioContext {
      constructor(channels: number, length: number, rate: number) {
        super(channels, length, rate);
        window.renders++;
      }
    } as typeof OfflineAudioContext;
  });
  for (const n of [16, 15]) {
    // 16 rows at 40 BPM = 6 seconds per order entry.
    const text = JSON.stringify({
      ...song,
      bpm: 40,
      patterns: [{ rows: song.patterns[0].rows.slice(0, 16) }],
      order: Array(n).fill(0),
      loop: 0,
    });
    await open(page, n + ".trk", text);
    await expect(page).toHaveTitle("Music - " + n + ".trk");
    await menu(page, "File", "Export WAV…");
    if (n === 16) {
      await expect(dialog(page)).toContainText(
        "This song is 1:36 long. Export WAV… takes songs up to 90 seconds.",
      );
      await expect(dialog(page).locator("input")).toHaveCount(0);
      await button(page, "OK").click();
      expect(await page.evaluate(() => window.renders)).toBe(0);
      await expect(page.getByRole("link")).toHaveCount(0);
    }
  }
  await answer(page, "15.wav");
  const link = page.getByRole("link", { name: "Download 15.wav" });
  await expect(link).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => window.renders)).toBe(1);
  expect(names).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.click();
  await checkWav(pending, "15.wav", 90);
});

// quick-tools-music.spec.ts R13 Export WAV after user activation has expired.
test("R12.a expired user activation leaves only the WAV link", async ({
  page,
}) => {
  await needsAudio(page);
  await direct(page);
  test.skip(
    !(await page.evaluate(() => "userActivation" in navigator)),
    "This browser has no activation expiry API.",
  );
  await page.evaluate(() => {
    window.automaticClicks = 0;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.automaticClicks++;
      click.call(this);
    };
    const start = OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering = async function () {
      while (navigator.userActivation.isActive)
        await new Promise(requestAnimationFrame);
      return start.call(this);
    };
    new MutationObserver((_, observer) => {
      if (!document.querySelector("a[download]")) return;
      observer.disconnect();
      console.log("WAV link ready");
    }).observe(document, { childList: true, subtree: true });
  });
  await menu(page, "File", "Export WAV…");
  // A Playwright evaluation renews activation. Wait for the page's own event.
  const shown = page.waitForEvent(
    "console",
    (msg) => msg.text() === "WAV link ready",
  );
  await answer(page, "demo.wav");
  await shown;
  expect(await page.evaluate(() => window.automaticClicks)).toBe(0);
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download demo.wav" }).click();
  await checkWav(pending, "demo.wav", seconds);
});

async function closed(page: Page) {
  await expect(frame(page)).toHaveCount(0);
  await expect(start(page)).toBeFocused();
  await expect(win(page).locator("picture img")).toBeVisible();
  await expect(bar(page)).toHaveText("music maker");
}

// host-proc.spec.ts R10.a dirty Writer, apps-frame.spec.ts R7.a both cancellations.
test("R7.a clean Close, Cancel, canceled name, Don't save and fresh settings", async ({
  page,
}) => {
  const app = await ready(page);
  await file(app, "Close");
  await closed(page);
  await start(page).press("Enter");
  await expect(grid(app)).toBeFocused();
  await file(app, "New");
  await grid(app).press("]");
  await grid(app).press("z");
  await button(app, "Loop").press("Enter");
  for (const choice of ["Cancel", "Save"]) {
    await file(app, "Close");
    await expect(dialog(app)).toContainText("Save this song before closing?");
    await button(app, choice).press("Enter");
    if (choice === "Save") {
      await expect(dialog(app).locator("input")).toHaveValue("untitled.trk");
      await button(app, "Cancel").press("Enter");
    }
    await expect(dialog(app)).toHaveCount(0);
    await expect(cell(app).locator(".n")).toHaveText("C-5");
    await expect(bar(page)).toHaveText("Music - untitled *");
  }
  await file(app, "Close");
  await button(app, "Don't save").press("Enter");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
  await start(page).press("Enter");
  await expect(grid(app)).toBeFocused();
  await expect(button(app, "Loop")).toHaveAttribute("aria-pressed", "true");
  await expect(field(app, "Octave").locator(".stepper-value")).toHaveText("4");
  await expect(bar(page)).toHaveText("Music - demo.trk");
  await expect(cell(app).locator(".n")).toHaveText("---");
});

// host-files.spec.ts R6.c blocked Save and apps-frame.spec.ts R7.a link until Start.
test("R7.a only Save on Close leaves the edited .trk under Start", async ({
  page,
}) => {
  const names = await blockAutomatic(page);
  const app = await ready(page);
  await grid(app).press("z");
  await file(app, "Close");
  await button(app, "Save").press("Enter");
  await closed(page);
  const link = win(page).getByRole("link", { name: "Download demo.trk" });
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.y).toBeGreaterThan(
    (await start(page).boundingBox())!.y,
  );
  expect(names).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.press("Enter");
  expect((await downloaded(pending, "demo.trk")).toString()).toBe(edited);
  await start(page).press("Enter");
  await expect(grid(app)).toBeFocused();
  await expect(link).toHaveCount(0);
  await grid(app).press("Control+s");
  await expect(app.getByRole("link")).toBeVisible();
  await grid(app).press("z");
  await file(app, "Close");
  await button(app, "Don't save").press("Enter");
  await closed(page);
  await expect(link).toHaveCount(0);
});

// quick-tools.spec.ts R12.a song and settings reset. host-styles.spec.ts R14.a theme change.
test("R2.b direct Close reloads, a theme change keeps work", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await direct(page);
  await grid(page).press("z");
  await button(page, "Loop").click();
  await expect(grid(page)).toHaveCSS("color", "rgb(255, 241, 232)");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(grid(page)).toHaveCSS("color", "rgb(0, 228, 54)");
  await expect(cell(page).locator(".n")).toHaveText("C-4");
  await menu(page, "File", "Close");
  const reload = page.waitForEvent(
    "framenavigated",
    (f) => f === page.mainFrame(),
  );
  await button(page, "Don't save").click();
  await reload;
  await expect(page).toHaveTitle("Music - demo.trk");
  await expect(cell(page).locator(".n")).toHaveText("---");
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "true");
});
