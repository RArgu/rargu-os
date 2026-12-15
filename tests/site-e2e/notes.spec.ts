import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const text = (page: Page) => page.locator("textarea");
const dialog = (page: Page) => page.locator("dialog[open]");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const label = (page: Page, name: string) =>
  page.getByRole("menu").getByText(name, { exact: true });
const ready = (page: Page) =>
  expect(page.locator("html")).toHaveAttribute("data-state", "ready");

async function open(page: Page) {
  await page.goto("/apps/notes/");
  await ready(page);
  await page.evaluate(() => document.fonts.ready);
}

async function menu(page: Page, header: string, ...commands: string[]) {
  await button(page, header).click();
  for (const command of commands) await label(page, command).click();
}

async function accept(page: Page, proposed: string, name = proposed) {
  const input = dialog(page).locator("input");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(proposed);
  await input.fill(name);
  await button(page, "OK").click();
}

async function downloaded(
  pending: Promise<Download>,
  name: string,
  contents: string,
) {
  const download = await pending;
  expect(download.suggestedFilename()).toBe(name);
  expect(await readFile(await download.path())).toEqual(Buffer.from(contents));
}

function selection(page: Page) {
  return text(page).evaluate((el: HTMLTextAreaElement) => [
    el.selectionStart,
    el.selectionEnd,
  ]);
}

async function inside(page: Page) {
  const outside = await page.evaluate(() => {
    const bad: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth)
      bad.push("horizontal scroll");
    for (const el of document.querySelectorAll(
      "button,textarea,input,a,.statusbar,[role=menuitem],.host-panel",
    )) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      if (
        r.x < -1 ||
        r.y < -1 ||
        r.right > innerWidth + 1 ||
        r.bottom > innerHeight + 1
      )
        bad.push(el.outerHTML.slice(0, 150));
    }
    return bad;
  });
  expect(outside).toEqual([]);
}

// quick-tools-notes.spec.ts R9 Notes starts with an empty untitled document,
// R9 Notes started by its card icon takes the caret. A direct visit activates the page.
for (const [width, height] of [
  [1280, 800],
  [390, 844],
]) {
  test(`R1.a Notes fills ${width} × ${height} with every control inside`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const area = text(page);
    await expect(area).toBeFocused();
    await expect(area).toHaveValue("");
    await expect(page).toHaveTitle("Notes - untitled");
    await expect(page.locator(".statusbar span")).toHaveText([
      "Ln 1, Col 1",
      "0 chars",
      "",
    ]);
    const box = (await page.locator("main").boundingBox())!;
    expect(Math.abs(box.width - width)).toBeLessThan(1);
    expect(Math.abs(box.height - height)).toBeLessThan(1);
    expect(await page.locator("main").evaluate((el) => el.clientWidth)).toBe(
      Math.max(width, 420),
    );
    const rect = (await area.boundingBox())!;
    expect(rect.height).toBeGreaterThan(height - 60);
    expect(Math.abs(rect.width - width)).toBeLessThan(1);
    await page.keyboard.type("hi");
    await page.keyboard.press("Enter");
    await page.keyboard.type("!");
    await expect(area).toHaveValue("hi\n!");
    await expect(page.locator(".statusbar span")).toHaveText([
      "Ln 2, Col 2",
      "4 chars",
      "modified",
    ]);
    await expect(page).toHaveTitle("Notes - untitled *");
    await menu(page, "Edit", "Replace…");
    await expect(page.locator(".writer-find button")).toHaveText([
      "Next",
      "Prev",
      "Replace",
      "All",
      "×",
    ]);
    await inside(page);
    await menu(page, "File", "Save As…");
    await expect(dialog(page)).toBeVisible();
    expect(await dialog(page).evaluate((el) => el.matches(":modal"))).toBe(
      true,
    );
    await inside(page);
    await button(page, "Cancel").click();
    await menu(page, "View", "Font size");
    await expect(label(page, "2x")).toBeVisible();
    await inside(page);
    await label(page, "2x").click();
    await expect(area).toHaveCSS("font-size", "32px");
  });
}

test("R1.a resize keeps the home client height on a short page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 327 });
  await open(page);
  await expect(page.locator("main")).toHaveCSS("height", "327px");
  await page.setViewportSize({ width: 360, height: 220 });
  await expect
    .poll(() =>
      page.locator("main").evaluate((el) => [el.clientWidth, el.clientHeight]),
    )
    .toEqual([420, 327]);
  await expect
    .poll(() =>
      page
        .locator("main")
        .evaluate(
          (el) =>
            Math.round(el.getBoundingClientRect().width) -
            document.documentElement.clientWidth,
        ),
    )
    .toBe(0);
});

// host-files.spec.ts assumption 1: the four apps start and open every menu (Notes).
const menus = {
  File: ["New", "Open…Ctrl+O", "SaveCtrl+S", "Save As…", "Close"],
  Edit: [
    "UndoCtrl+Z",
    "RedoCtrl+Y",
    "CutCtrl+X",
    "CopyCtrl+C",
    "PasteCtrl+V",
    "Find…Ctrl+F",
    "Replace…Ctrl+H",
    "Select AllCtrl+A",
  ],
  View: ["Word wrap", "Font size"],
  Help: ["About Notes"],
};

test("R2.b menu order, shortcut labels, arrow keys and About Notes", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("menubar").locator("button")).toHaveText(
    Object.keys(menus),
  );
  await button(page, "File").focus();
  await page.keyboard.press("ArrowDown");
  for (const [name, items] of Object.entries(menus)) {
    if (name !== "File") await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("menuitem")).toHaveText(items);
    await inside(page);
  }
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "About Notes" })).toBeVisible();
  await expect(dialog(page).locator(".dialog-message")).toHaveText(
    "Notes 1.0.0\nA RArgu OS program (pid 1).",
  );
  await expect(button(page, "OK")).toBeFocused();
  await button(page, "OK").click();
  await expect(button(page, "File")).toBeFocused();
  await menu(page, "Help", "About Notes");
  await button(page, "Close").click();
  await expect(dialog(page)).toHaveCount(0);
});

// quick-tools-notes.spec.ts R9.a typed 'hello', File → Save downloads untitled.txt
// with bytes 'hello'. A second Save downloads it again.
test("R12.a first Save, second Save, and the latest Download link", async ({
  page,
}) => {
  await open(page);
  await page.keyboard.type("hello");
  const first = page.waitForEvent("download");
  await menu(page, "File", "Save");
  await accept(page, "untitled.txt");
  await downloaded(first, "untitled.txt", "hello");
  await expect(page).toHaveTitle("Notes - untitled.txt");
  await text(page).press("End");
  await page.keyboard.type("!");
  const second = page.waitForEvent("download");
  await menu(page, "File", "Save");
  await downloaded(second, "untitled.txt", "hello!");
  await expect(page.getByRole("link")).toHaveCount(1);
  const manual = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download untitled.txt" }).click();
  await downloaded(manual, "untitled.txt", "hello!");
});

// quick-tools-notes.spec.ts R9 Save As downloads under a typed name. An opened .md saves
// under its own name. The picker lists the text formats.
// host-files.spec.ts R6.a Writer: Save As downloads n.txt, Save downloads the new bytes,
// an opened file saves under its own name.
test("R12.a named saves, Ctrl+S, the picker filters and an opened file", async ({
  page,
}) => {
  await open(page);
  const got: string[] = [];
  page.on("download", (d) => got.push(d.suggestedFilename()));
  await text(page).fill("hello");
  await menu(page, "File", "Save As…");
  const typed = page.waitForEvent("download");
  await accept(page, "untitled.txt", "n.txt");
  await downloaded(typed, "n.txt", "hello");
  await text(page).fill("hello again");
  const again = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  await downloaded(again, "n.txt", "hello again");
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "File", "Open…");
  const fc = await chooser;
  expect(await fc.element().getAttribute("accept")).toBe(
    ".md,.txt,.json,.js,.trk,.log",
  );
  await fc.setFiles({
    name: "notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Notes\n"),
  });
  await expect(text(page)).toHaveValue("# Notes\n");
  await expect(page).toHaveTitle("Notes - notes.md");
  const own = page.waitForEvent("download");
  await menu(page, "File", "Save");
  await downloaded(own, "notes.md", "# Notes\n");
  await menu(page, "File", "Save As…");
  const as = page.waitForEvent("download");
  await accept(page, "notes.md");
  await downloaded(as, "notes.md", "# Notes\n");
  expect(got).toEqual(["n.txt", "n.txt", "notes.md", "notes.md"]);
});

// host-files.spec.ts R6.b Paint: a cancelled picker shows no error, applied to dirty Notes.
test("R12.a dirty Ctrl+O waits for the choice, a canceled picker keeps the draft", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  await area.fill("draft");
  let calls = 0;
  page.on("filechooser", () => calls++);
  await area.press("Control+o");
  await expect(dialog(page)).toContainText("Save your changes first?");
  await button(page, "Cancel").click();
  await expect(dialog(page)).toHaveCount(0);
  expect(calls).toBe(0);
  await area.press("Control+o");
  const picker = page.waitForEvent("filechooser");
  await button(page, "Don't save").click();
  await (await picker).setFiles([]);
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await expect(dialog(page)).toHaveCount(0);
  expect(calls).toBe(1);
  await expect(area).toHaveValue("draft");
  await expect(page).toHaveTitle("Notes - untitled *");
  await area.press("Control+o");
  await button(page, "Save").click();
  const save = page.waitForEvent("download");
  const opened = page.waitForEvent("filechooser");
  await accept(page, "untitled.txt");
  await downloaded(save, "untitled.txt", "draft");
  await (await opened).setFiles("tests/fixtures/host/opened.txt");
  await expect(area).toHaveValue("opened text");
  await expect(page).toHaveTitle("Notes - opened.txt");
});

// quick-tools-notes.spec.ts R9 Open… takes a 1 MiB text. A larger one is refused and the text stays.
test("R12.a open at the limit, dirty Open above it, save above the UTF-8 byte limit", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  const MiB = 1024 * 1024;
  const first = page.waitForEvent("filechooser");
  await menu(page, "File", "Open…");
  await (
    await first
  ).setFiles({
    name: "big.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(MiB, "a"),
  });
  await expect(page).toHaveTitle("Notes - big.txt");
  expect(
    await area.evaluate((el: HTMLTextAreaElement) => el.value.length),
  ).toBe(MiB);
  await area.fill("keep");
  await menu(page, "File", "Open…");
  const second = page.waitForEvent("filechooser");
  await button(page, "Don't save").click();
  await (
    await second
  ).setFiles({
    name: "huge.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(MiB + 1, "a"),
  });
  await expect(dialog(page)).toContainText("Writer opens files up to 1 MB.");
  await button(page, "OK").click();
  await expect(area).toHaveValue("keep");
  await expect(page).toHaveTitle("Notes - big.txt *");
  await area.fill("é".repeat(MiB / 2 + 1));
  await area.press("Control+s");
  await expect(dialog(page)).toContainText("Writer saves files up to 1 MB.");
  await button(page, "OK").click();
  await expect(page).toHaveTitle("Notes - big.txt *");
  await expect(page.getByRole("link")).toHaveCount(0);
});

test("R12.a a .json file opens as plain text, even with invalid JSON", async ({
  page,
}) => {
  await open(page);
  const chooser = page.waitForEvent("filechooser");
  await text(page).press("Control+o");
  await (
    await chooser
  ).setFiles({
    name: "draft.json",
    mimeType: "application/json",
    buffer: Buffer.from("{ unfinished"),
  });
  await expect(text(page)).toHaveValue("{ unfinished");
  await expect(page).toHaveTitle("Notes - draft.json");
  await expect(dialog(page)).toHaveCount(0);
});

// host-files.spec.ts R6.c downloads blocked: a save shows a Download link that downloads the bytes.
test("R12.a a blocked automatic download leaves a keyboard link and Dismiss", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    document.addEventListener("click", (e) => {
      if (
        !e.isTrusted &&
        e.target instanceof HTMLAnchorElement &&
        e.target.download
      )
        e.preventDefault();
    });
  });
  const got: Download[] = [];
  page.on("download", (d) => got.push(d));
  await text(page).fill("hello");
  await menu(page, "File", "Save As…");
  await accept(page, "untitled.txt", "n.txt");
  const link = page.getByRole("link", { name: "Download n.txt" });
  await expect(link).toBeVisible();
  await text(page).fill("later draft");
  const pending = page.waitForEvent("download");
  await link.press("Enter");
  await downloaded(pending, "n.txt", "hello");
  expect(got).toHaveLength(1);
  await button(page, "Dismiss download").click();
  await expect(link).toHaveCount(0);
});

// quick-tools-notes.spec.ts R10.a Tab types spaces and Escape leaves the editor.
// R10 after Escape and the skipped Tab, a click in the editor types again.
// R10 Escape with a Notes menu open closes the menu only. The next Esc leaves the editor.
test("R2.b Tab inserts spaces, three Escapes close Font size, View and the text", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  await page.keyboard.type("abc");
  await page.keyboard.press("Tab");
  await expect(area).toHaveValue("abc  ");
  await menu(page, "View", "Font size");
  await expect(page.getByRole("menu")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(1);
  await expect(label(page, "Word wrap")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(area).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type("d");
  await page.keyboard.press("Escape");
  await expect(area).not.toBeFocused();
  await expect(area).toHaveValue("abc  d");
  await area.click();
  await page.keyboard.press("End");
  await page.keyboard.type("e");
  await expect(area).toHaveValue("abc  de");
});

// quick-tools-notes.spec.ts R10 Escape in the Save As dialog cancels it only.
// R10 Escape in the Find bar closes it only. The editor keeps the focus and types.
test("R2.b Escape unwinds Save As, Find and the editor in that order", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  await page.keyboard.type("abc");
  await menu(page, "File", "Save As…");
  await expect(dialog(page).locator("input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(area).toBeFocused();
  await menu(page, "Edit", "Find…");
  const find = page.getByPlaceholder("Find", { exact: true });
  await expect(find).toBeFocused();
  await page.keyboard.press("Control+s");
  await expect(dialog(page).locator("input")).toBeFocused();
  await area.focus();
  await expect(area).not.toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(find).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(find).toBeHidden();
  await expect(area).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type("d");
  await expect(area).toHaveValue("abcd");
  await page.keyboard.press("Escape");
  await expect(area).not.toBeFocused();
});

// host-files.spec.ts R6.a a fixture's write to ~/.config/x.json downloads nothing.
// R7.a ~/.config/paint.json is gone after a reload, applied to Notes settings.
test("R2.b Word wrap, Font size, checkmarks and a clean Close", async ({
  page,
}) => {
  await open(page);
  const got: Download[] = [];
  page.on("download", (d) => got.push(d));
  const area = text(page);
  await expect(area).toHaveAttribute("wrap", "soft");
  await menu(page, "View");
  const checks = page.locator(".menu-item:has(.glyph.check) .menu-label");
  await expect(checks).toHaveText(["Word wrap"]);
  await label(page, "Word wrap").click();
  await expect(area).toHaveAttribute("wrap", "off");
  await menu(page, "View", "Font size");
  await expect(checks).toHaveText(["1x"]);
  await label(page, "2x").click();
  await expect(area).toHaveCSS("font-size", "32px");
  await menu(page, "View", "Font size");
  await expect(checks).toHaveText(["2x"]);
  await label(page, "1x").click();
  await expect(area).toHaveCSS("font-size", "16px");
  await expect(page.getByRole("link")).toHaveCount(0);
  const reload = page.waitForEvent("load");
  await menu(page, "File", "Close");
  await reload;
  await ready(page);
  await expect(area).toHaveAttribute("wrap", "soft");
  expect(got).toHaveLength(0);
});

test("R2.b New and dirty Close honor Cancel, Save, a canceled name and Don't save", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  await area.fill("one");
  await menu(page, "File", "New");
  await expect(dialog(page)).toContainText("Save your changes first?");
  await button(page, "Cancel").click();
  await expect(area).toHaveValue("one");
  await menu(page, "File", "New");
  await button(page, "Don't save").click();
  await expect(area).toHaveValue("");
  await expect(page).toHaveTitle("Notes - untitled");
  await area.fill("two");
  await menu(page, "File", "Close");
  await expect(dialog(page)).toContainText("Save your changes before closing?");
  await expect(dialog(page).locator(".dialog-buttons button")).toHaveText([
    "Save",
    "Don't save",
    "Cancel",
  ]);
  await button(page, "Cancel").click();
  await expect(area).toHaveValue("two");
  await menu(page, "File", "Close");
  await button(page, "Save").click();
  await expect(dialog(page).locator("input")).toHaveValue("untitled.txt");
  await button(page, "Cancel").click();
  await expect(area).toHaveValue("two");
  await expect(page).toHaveTitle("Notes - untitled *");
  await menu(page, "File", "Close");
  const reload = page.waitForEvent("load");
  await button(page, "Don't save").click();
  await reload;
  await ready(page);
  await expect(area).toHaveValue("");
  await expect(page).toHaveTitle("Notes - untitled");
});

test("R2.b dirty Close saves the requested bytes before reload", async ({
  page,
}) => {
  await open(page);
  await text(page).fill("keep");
  await menu(page, "File", "Close");
  await button(page, "Save").click();
  const reload = page.waitForEvent("load");
  const save = page.waitForEvent("download");
  await accept(page, "untitled.txt", "saved.txt");
  await downloaded(save, "saved.txt", "keep");
  await reload;
  await ready(page);
  await expect(text(page)).toHaveValue("");
});

// R2.b from writer/main.ts buildMenu. Text fields keep native Ctrl editing.
// Press the listed shortcuts on a header to exercise the app's commands in all three engines.
for (const via of ["menu", "shortcut"]) {
  test(`R2.b Undo, Redo, Select All, Copy, Cut and Paste by ${via}`, async ({
    page,
  }) => {
    await open(page);
    const area = text(page);
    const edit = async (name: string, key: string) => {
      if (via === "menu") await menu(page, "Edit", name);
      else await button(page, "Edit").press("Control+" + key);
    };
    // Observe native commands. Supply deterministic clipboard input without a system permission prompt.
    await page.evaluate(() => {
      const area = document.querySelector("textarea")!;
      for (const type of ["copy", "cut"])
        document.addEventListener(type, () => {
          area.dataset[type] = area.value.slice(
            area.selectionStart,
            area.selectionEnd,
          );
        });
      Object.defineProperty(navigator, "clipboard", {
        value: { readText: async () => "pasted" },
      });
    });
    await page.keyboard.type("a");
    await edit("Undo", "z");
    await expect(area).toHaveValue("");
    await edit("Redo", "y");
    await expect(area).toHaveValue("a");
    await edit("Select All", "a");
    expect(await selection(page)).toEqual([0, 1]);
    await edit("Copy", "c");
    await expect(area).toHaveAttribute("data-copy", "a");
    await expect(area).toHaveValue("a");
    await edit("Select All", "a");
    await edit("Cut", "x");
    await expect(area).toHaveAttribute("data-cut", "a");
    await expect(area).toHaveValue("");
    await edit("Paste", "v");
    await expect(area).toHaveValue("pasted");
    await expect(page).toHaveTitle("Notes - untitled *");
  });
}

test("R2.b Find, Next, Prev, Enter, Shift+Enter, Replace, All and ×", async ({
  page,
}) => {
  await open(page);
  const area = text(page);
  await area.fill("one TWO One");
  await area.press("Control+f");
  const find = page.getByPlaceholder("Find", { exact: true });
  const replacement = page.getByPlaceholder("Replace with");
  await expect(find).toBeFocused();
  await expect(replacement).toBeHidden();
  await find.fill("one");
  await find.press("Enter");
  expect(await selection(page)).toEqual([0, 3]);
  await button(page, "Next").click();
  expect(await selection(page)).toEqual([8, 11]);
  await button(page, "Prev").click();
  expect(await selection(page)).toEqual([0, 3]);
  await button(page, "Next").click();
  await find.press("Shift+Enter");
  expect(await selection(page)).toEqual([0, 3]);
  await page.keyboard.press("Escape");
  await expect(find).toBeHidden();
  await menu(page, "Edit", "Replace…");
  await expect(find).toHaveValue("one");
  await replacement.fill("1");
  await button(page, "Replace").click();
  await expect(area).toHaveValue("1 TWO One");
  expect(await selection(page)).toEqual([6, 9]);
  await button(page, "×").click();
  await expect(find).toBeHidden();
  await expect(area).toBeFocused();
  await area.press("Control+h");
  await expect(replacement).toBeVisible();
  await find.fill("o");
  await replacement.fill("$&");
  const message = page.waitForEvent("console", (m) =>
    m.text().includes("Replaced 2 occurrences"),
  );
  await button(page, "All").click();
  await message;
  await expect(area).toHaveValue("1 TW$& $&ne");
  await find.fill("missing");
  const miss = page.waitForEvent("console", (m) =>
    m.text().includes('"missing" not found'),
  );
  await button(page, "Next").click();
  await miss;
  await expect(area).toHaveValue("1 TW$& $&ne");
});

// host-styles.spec.ts R14.a dark scheme and change to light, R16.a reduced motion before load.
// 015 R7 keeps the Notes paper yellow. The host's paper, focus ring and default roles change.
test("R14.a theme and motion change live without losing work", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await open(page);
  const area = text(page);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-motion", "reduced");
  await area.fill("draft");
  const colors = () =>
    area.evaluate((el) => {
      const cs = getComputedStyle(el);
      const value = (key: string) => cs.getPropertyValue(key).trim();
      return [
        value("--u"),
        value("--text-size"),
        value("--paper"),
        value("--focus"),
        getComputedStyle(document.documentElement)
          .getPropertyValue("--t-chrome")
          .trim(),
        cs.backgroundColor,
        cs.color,
      ];
    });
  const yellow = ["rgb(255, 243, 168)", "rgb(59, 42, 20)"];
  await expect
    .poll(colors)
    .toEqual(["1px", "16px", "#111a33", "#7f6b3a", "#1d2b53", ...yellow]);
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await expect(root).toHaveAttribute("data-motion", "full");
  await expect
    .poll(colors)
    .toEqual(["1px", "16px", "#fff1e8", "#1d2b53", "#c2c3c7", ...yellow]);
  await expect(area).toHaveValue("draft");
  await expect(page).toHaveTitle("Notes - untitled *");
});
