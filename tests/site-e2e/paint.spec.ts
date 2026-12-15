import { readFile } from "node:fs/promises";
import type { Download, FrameLocator, Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

type Point = [number, number];
type App = Page | FrameLocator;
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [255, 0, 77, 255];
const BLUE = [41, 173, 255, 255];
const picture = (app: App) => app.locator("canvas.paint-canvas");
const dialog = (app: App) => app.getByRole("dialog");
const button = (app: App, name: string) =>
  app.getByRole("button", { name, exact: true });
const item = (app: App, name: string) =>
  app.getByRole("menu").getByText(name, { exact: true });
const FIX = "tests/fixtures/quick-tools/";

async function direct(page: Page) {
  await page.goto("/apps/paint/");
  await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
  await page.evaluate(() => document.fonts.ready);
}

async function menu(page: Page, header: string, command: string) {
  await button(page, header).click();
  await item(page, command).click();
}

function shown(app: App, points: Point[] = []) {
  return picture(app).evaluate((canvas: HTMLCanvasElement, points) => {
    const ctx = canvas.getContext("2d")!;
    return [
      canvas.width,
      canvas.height,
      ...points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]),
    ];
  }, points);
}

// At 2x even the narrowest page has a whole mouse coordinate in each pixel.
async function draw(
  page: Page,
  from: Point,
  to?: Point,
  right = false,
  via?: Point,
) {
  const box = (await picture(page).boundingBox())!;
  const [w, h] = (await shown(page)) as number[];
  const move = ([x, y]: Point) =>
    page.mouse.move(
      Math.round(box.x + ((x + 0.5) * box.width) / w),
      Math.round(box.y + ((y + 0.5) * box.height) / h),
    );
  const options = { button: right ? ("right" as const) : ("left" as const) };
  await move(from);
  await page.mouse.down(options);
  if (via) await move(via);
  if (to) await move(to);
  await page.mouse.up(options);
}

// quick-tools-paint.spec.ts R4 blank white canvas, quick-tools.spec.ts R2.a
// every control reachable, host-files.spec.ts R8.a tool icons.
test("R1.a, R2.b the desktop tools and the blank picture fit the page", async ({
  page,
}) => {
  await direct(page);
  await expect(page).toHaveTitle("Paint - untitled");
  expect(
    await shown(page, [
      [0, 0],
      [319, 199],
      [160, 100],
    ]),
  ).toEqual([320, 200, WHITE, WHITE, WHITE]);
  await expect(page.locator(".statusbar span")).toHaveText([
    "320×200",
    "1x",
    "",
  ]);
  await expect(button(page, "Pencil")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Outline shapes")).toBeDisabled();
  await expect(button(page, "Filled shapes")).toBeDisabled();
  const icons = page.getByRole("toolbar", { name: "Tools" }).locator(".icon");
  expect(
    await icons.evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el);
        return /url\(/.test(style.backgroundImage + style.maskImage)
          ? (el as HTMLElement).dataset.icon
          : null;
      }),
    ),
  ).toEqual([
    "tool-pencil",
    "tool-eraser",
    "tool-fill",
    "tool-line",
    "tool-rect",
    "tool-ellipse",
    "tool-select",
    "tool-picker",
  ]);
  expect(
    await page.evaluate(() => {
      const bad = [
        ...document.querySelectorAll("button, canvas, .statusbar"),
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
        ...bad.map((el) => el.outerHTML),
      ];
    }),
  ).toEqual([false]);
});

// quick-tools.spec.ts R8.a R3 retained menus and About after a rebuild.
const menus = {
  File: [
    "New…",
    "Open…Ctrl+O",
    "SaveCtrl+S",
    "Save As…",
    "Export to Downloads",
    "Close",
  ],
  Edit: ["UndoCtrl+Z", "RedoCtrl+Y", "Select AllCtrl+A", "Clear SelectionDel"],
  View: [
    "Zoom 1x",
    "Zoom 2x",
    "Zoom 4x",
    "Zoom InCtrl+Plus",
    "Zoom OutCtrl+Minus",
    "Pixel Grid",
  ],
  Help: ["About Paint"],
};

test("R2.b all menu labels and shortcuts, Zoom, Pixel Grid and About", async ({
  page,
}) => {
  await direct(page);
  await expect(page.locator(".menubar-item")).toHaveText(Object.keys(menus));
  for (const [header, names] of Object.entries(menus)) {
    await button(page, header).click();
    await expect(page.getByRole("menuitem")).toHaveText(names);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
  const grid = page.locator(".paint-grid");
  async function zoom(z: number) {
    await expect(page.locator(".statusbar span").nth(1)).toHaveText(z + "x");
    await expect(picture(page)).toHaveCSS("width", 320 * z + "px");
    await button(page, "View").click();
    await expect(page.locator(".menu-item.disabled .menu-label")).toHaveText(
      z === 1
        ? ["Zoom Out", "Pixel Grid"]
        : z === 2
          ? ["Pixel Grid"]
          : ["Zoom In"],
    );
    await expect(
      page.locator(".menu-item:has(.glyph.check) .menu-label").first(),
    ).toHaveText("Zoom " + z + "x");
    await page.keyboard.press("Escape");
  }
  await zoom(1);
  await menu(page, "View", "Zoom 2x");
  await zoom(2);
  await menu(page, "View", "Zoom In");
  await zoom(4);
  await expect(grid).toBeHidden();
  await menu(page, "View", "Pixel Grid");
  await expect(grid).toBeVisible();
  await menu(page, "View", "Zoom Out");
  await zoom(2);
  await expect(grid).toBeHidden();
  await page.keyboard.press("Control+Shift+Equal");
  await zoom(4);
  await expect(grid).toBeVisible();
  await page.keyboard.press("Control+-");
  await zoom(2);
  await menu(page, "View", "Zoom 1x");
  await zoom(1);
  await menu(page, "View", "Zoom 4x");
  await zoom(4);
  await button(page, "View").click();
  await expect(
    page.locator(".menu-item:has(.glyph.check) .menu-label"),
  ).toHaveText(["Zoom 4x", "Pixel Grid"]);
  await item(page, "Pixel Grid").click();
  await expect(grid).toBeHidden();
  await button(page, "Help").press("ArrowDown");
  await expect(page.getByRole("menuitem")).toHaveText(["About Paint"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveAccessibleName("About Paint");
  await expect(dialog(page)).toContainText(
    "Paint 1.0.0 A RArgu OS program (pid 1).",
  );
  await expect(button(page, "OK")).toBeFocused();
  await button(page, "OK").click();
  await expect(button(page, "Help")).toBeFocused();
});

// host-window.spec.ts R3.a Paint File → New, R3 every control shown, Esc and focus return.
test("R2.b, R12 New Picture is modal, remembers an accepted size and guards a dirty picture", async ({
  page,
}) => {
  await direct(page);
  const pencil = button(page, "Pencil");
  await pencil.focus();
  const open = () => menu(page, "File", "New…");
  const radio = (name: string) => page.getByRole("radio", { name });
  const small = radio("160 × 100");
  const medium = radio("320 × 200");
  await open();
  await expect(page.locator("dialog:modal")).toHaveAccessibleName(
    "New Picture",
  );
  await expect(dialog(page)).toContainText("Canvas size");
  await expect(medium).toBeChecked();
  await expect(medium).toBeFocused();
  await expect(dialog(page).locator(".host-child")).toHaveCSS("width", "190px");
  await expect(dialog(page).locator(".host-child")).toHaveCSS(
    "height",
    "132px",
  );
  for (const control of await dialog(page).locator("button, label").all())
    await expect(control).toBeInViewport({ ratio: 0.99 });
  await pencil.focus();
  await expect(medium).toBeFocused();
  const box = (await picture(page).boundingBox())!;
  await page.mouse.click(box.x + 8, box.y + 8);
  await expect(dialog(page)).toBeVisible();
  await small.check();
  await button(page, "Cancel").click();
  await expect(pencil).toBeFocused();
  await expect(page).toHaveTitle("Paint - untitled");
  expect(await shown(page)).toEqual([320, 200]);
  await open();
  await expect(medium).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(pencil).toBeFocused();
  await open();
  await button(page, "Close").click();
  await expect(pencil).toBeFocused();
  await open();
  await small.check();
  await small.press("Enter");
  await expect.poll(() => shown(page)).toEqual([160, 100]);
  await picture(page).click();
  await open();
  await expect(dialog(page)).toContainText("Save your picture first?");
  await button(page, "Cancel").click();
  await expect(page).toHaveTitle("Paint - untitled *");
  await open();
  await button(page, "Don't save").click();
  await expect(small).toBeChecked();
  await medium.check();
  await button(page, "OK").click();
  await expect(page).toHaveTitle("Paint - untitled");
  expect(await shown(page, [[80, 50]])).toEqual([320, 200, WHITE]);
});

// Additional desktop controls from src/apps/paint/main.ts:96–130,211–325,771–891.
test("R2.b swatches, swap, brush sizes, Pencil, Eraser and Picker use both colors", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  const fg = page.locator(".paint-fg"),
    bg = page.locator(".paint-bg");
  await expect(fg).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(bg).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const palette = [
    "000000",
    "1d2b53",
    "7e2553",
    "008751",
    "ab5236",
    "5f574f",
    "c2c3c7",
    "fff1e8",
    "ff004d",
    "ffa300",
    "ffec27",
    "00e436",
    "29adff",
    "83769c",
    "ff77a8",
    "ffccaa",
  ];
  await expect(page.locator(".paint-swatch")).toHaveCount(16);
  await button(page, "Color 8").click();
  for (const [i, hex] of palette.entries()) {
    const color = "rgb(" + [...Buffer.from(hex, "hex")].join(", ") + ")";
    await button(page, "Color " + i).click();
    await expect(fg).toHaveCSS("background-color", color);
  }
  await button(page, "Color 8").click();
  await button(page, "Color 12").click({ button: "right" });
  await expect(bg).toHaveCSS("background-color", "rgb(41, 173, 255)");
  for (const size of [2, 4, 1]) {
    await button(page, "Brush " + size + " px").click();
    const x = 10 * size;
    await draw(page, [x, 20]);
    const start = x - Math.floor(size / 2);
    expect(
      await shown(page, [
        [start - 1, 20],
        [start, 20],
        [start + size - 1, 20],
        [start + size, 20],
      ]),
    ).toEqual([320, 200, WHITE, RED, RED, WHITE]);
  }
  await expect(page.locator(".statusbar span").last()).toHaveText("x:10 y:20");
  await draw(page, [50, 20], [70, 20], true);
  await button(page, "Eraser").click();
  await draw(page, [10, 20]);
  await draw(page, [60, 20], undefined, true);
  expect(
    await shown(page, [
      [10, 20],
      [50, 20],
      [60, 20],
      [70, 20],
    ]),
  ).toEqual([320, 200, BLUE, BLUE, RED, BLUE]);
  await button(page, "Swap foreground and background").click();
  await expect(fg).toHaveCSS("background-color", "rgb(41, 173, 255)");
  await expect(bg).toHaveCSS("background-color", "rgb(255, 0, 77)");
  await button(page, "Picker").click();
  await draw(page, [60, 20]);
  await draw(page, [70, 20], undefined, true);
  await expect(fg).toHaveCSS("background-color", "rgb(255, 0, 77)");
  await expect(bg).toHaveCSS("background-color", "rgb(41, 173, 255)");
  await button(page, "Pencil").click();
  await draw(page, [80, 20]);
  expect(await shown(page, [[80, 20]])).toEqual([320, 200, RED]);
});

test("R2.b outline and filled Rect and Ellipse, and Fill inside a boundary", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  for (const [tool, x] of [
    ["Rect", 10],
    ["Ellipse", 50],
  ] as const) {
    await button(page, tool).click();
    const pts: Point[] = [
      [x, 10],
      [x + 10, 10],
      [x + 10, 20],
      [x + 21, 20],
    ];
    const outline = [
      320,
      200,
      tool === "Rect" ? BLACK : WHITE,
      BLACK,
      WHITE,
      WHITE,
    ];
    await draw(page, [x, 10], [x + 20, 30]);
    expect(await shown(page, pts)).toEqual(outline);
    await button(page, "Filled shapes").click();
    await draw(page, [x, 10], [x + 20, 30]);
    expect(await shown(page, [[x + 10, 20]])).toEqual([320, 200, BLACK]);
    await button(page, "Outline shapes").click();
    await expect(button(page, "Outline shapes")).toHaveClass(/pressed/);
    await button(page, tool).click();
    await expect(button(page, "Filled shapes")).toHaveClass(/pressed/);
    await button(page, tool).click();
    await draw(page, [x, 40], [x + 20, 60]);
    expect(
      await shown(
        page,
        pts.map(([px, py]) => [px, py + 30]),
      ),
    ).toEqual(outline);
  }
  await button(page, "Fill").click();
  await button(page, "Color 8").click();
  await draw(page, [20, 50]);
  expect(
    await shown(page, [
      [9, 50],
      [10, 50],
      [11, 50],
      [29, 50],
      [30, 50],
    ]),
  ).toEqual([320, 200, WHITE, BLACK, RED, RED, BLACK]);
});

test("R2.b Line, Select and move, Undo, Redo, Select All and Clear Selection by menu and key", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  await button(page, "Line").click();
  // The last preview replaces the bend at (20, 21).
  await draw(page, [10, 10], [30, 30], false, [20, 21]);
  const pixels = () =>
    shown(page, [
      [20, 20],
      [50, 20],
      [20, 21],
    ]);
  const original = [320, 200, BLACK, WHITE, WHITE],
    moved = [320, 200, WHITE, BLACK, WHITE],
    blank = [320, 200, WHITE, WHITE, WHITE];
  expect(await pixels()).toEqual(original);
  await button(page, "Select").click();
  await draw(page, [5, 5], [35, 35]);
  const selection = page.locator(".paint-marquee");
  await expect(selection).toHaveCSS("width", "62px");
  await draw(page, [20, 20], [50, 20]);
  expect(await pixels()).toEqual(moved);
  await menu(page, "Edit", "Undo");
  expect(await pixels()).toEqual(original);
  await menu(page, "Edit", "Redo");
  expect(await pixels()).toEqual(moved);
  await menu(page, "Edit", "Select All");
  await expect(selection).toHaveCSS("width", "640px");
  await menu(page, "Edit", "Clear Selection");
  expect(await pixels()).toEqual(blank);
  await page.keyboard.press("Control+z");
  expect(await pixels()).toEqual(moved);
  await page.keyboard.press("Control+y");
  expect(await pixels()).toEqual(blank);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+a");
  await expect(selection).toBeVisible();
  await expect(selection).toHaveCSS("height", "400px");
  await page.keyboard.press("Delete");
  await expect(selection).toBeHidden();
  expect(await pixels()).toEqual(blank);
});

// quick-tools-paint.spec.ts decodes downloads and checks the picture pixels.
async function png(
  page: Page,
  pending: Promise<Download>,
  name: string,
  points: Point[],
) {
  const file = await pending;
  expect(file.suggestedFilename()).toBe(name);
  const bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  return page.evaluate(
    async ({ base64, points }) => {
      const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(
        new Blob([data], { type: "image/png" }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      return [
        canvas.width,
        canvas.height,
        // WebKit saves a color profile, and its own decoder then reads 0 as 1.
        ...points.map(([x, y]) =>
          [...ctx.getImageData(x, y, 1, 1).data].map((v) => (v === 1 ? 0 : v)),
        ),
      ];
    },
    { base64: bytes.toString("base64"), points },
  );
}

async function acceptName(app: App, proposed: string, name: string) {
  await expect(dialog(app)).toHaveAccessibleName("Save As");
  const input = dialog(app).getByRole("textbox", { name: "File name:" });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(proposed);
  await input.fill(name);
  await input.press("Enter");
}

// quick-tools-paint.spec.ts R4.a a red stroke, Save As a.png, Save and Export.
// host-files.spec.ts R6.a Paint: Save As downloads a PNG under the name given.
test("R12.a Save As, Save and Export keep PNG dimensions, pixels and name", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  await button(page, "Color 8").click();
  await draw(page, [20, 20], [100, 20]);
  const points: Point[] = [
    [60, 20],
    [60, 100],
    [60, 40],
  ];
  const first = [320, 200, RED, WHITE, WHITE],
    next = [320, 200, RED, WHITE, RED];
  expect(await shown(page, points)).toEqual(first);
  await menu(page, "File", "Save As…");
  let pending = page.waitForEvent("download");
  await acceptName(page, "untitled.png", "a.png");
  expect(await png(page, pending, "a.png", points)).toEqual(first);
  await expect(page).toHaveTitle("Paint - a.png");
  await draw(page, [60, 40]);
  pending = page.waitForEvent("download");
  await menu(page, "File", "Export to Downloads");
  expect(await png(page, pending, "a.png", points)).toEqual(next);
  await expect(page).toHaveTitle("Paint - a.png *");
  pending = page.waitForEvent("download");
  await menu(page, "File", "Save");
  expect(await png(page, pending, "a.png", points)).toEqual(next);
  await expect(page).toHaveTitle("Paint - a.png");
  await menu(page, "File", "Save As…");
  pending = page.waitForEvent("download");
  await acceptName(page, "a.png", "copy");
  expect(await png(page, pending, "copy.png", points)).toEqual(next);
  await expect(page).toHaveTitle("Paint - copy.png");
});

// quick-tools-paint.spec.ts R4 Save of a new picture, Export untitled.png.
test("R12.a Export leaves the new picture unnamed, Ctrl+S adds .png", async ({
  page,
}) => {
  await direct(page);
  let pending = page.waitForEvent("download");
  await menu(page, "File", "Export to Downloads");
  expect(await png(page, pending, "untitled.png", [[0, 0]])).toEqual([
    320,
    200,
    WHITE,
  ]);
  await page.keyboard.press("Control+s");
  pending = page.waitForEvent("download");
  await acceptName(page, "untitled.png", "b");
  expect(await png(page, pending, "b.png", [[0, 0]])).toEqual([
    320,
    200,
    WHITE,
  ]);
  await expect(page).toHaveTitle("Paint - b.png");
});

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

// quick-tools-paint.spec.ts R13 blocked Export, host-files.spec.ts R6.c blocked Save.
test("R12.a Download gives the last saved PNG when automatic clicks are blocked", async ({
  page,
}) => {
  const downloads = await blockAutomatic(page);
  await direct(page);
  await menu(page, "File", "Export to Downloads");
  const link = page.getByRole("link");
  await expect(link).toHaveText("Download untitled.png");
  expect(downloads).toEqual([]);
  let pending = page.waitForEvent("download");
  await link.click();
  expect(await png(page, pending, "untitled.png", [[0, 0]])).toEqual([
    320,
    200,
    WHITE,
  ]);
  await menu(page, "File", "Save");
  await acceptName(page, "untitled.png", "pic");
  await expect(link).toHaveText("Download pic.png");
  pending = page.waitForEvent("download");
  await link.press("Enter");
  expect(await png(page, pending, "pic.png", [[0, 0]])).toEqual([
    320,
    200,
    WHITE,
  ]);
  expect(downloads).toEqual(["untitled.png", "pic.png"]);
  await button(page, "Dismiss download").click();
  await expect(link).toHaveCount(0);
});

async function openFile(page: Page, file: string) {
  const pending = page.waitForEvent("filechooser");
  await menu(page, "File", "Open…");
  const picker = await pending;
  expect(await picker.element().getAttribute("accept")).toBe(".png");
  await picker.setFiles(FIX + file);
}

// quick-tools-paint.spec.ts R4 Open small and 800 × 800, reject 801 × 800 and invalid.
// host-files.spec.ts R6.a an opened file saves under its own name.
test("R12.a Open to the PNG limit and keep the picture after both errors", async ({
  page,
}) => {
  await direct(page);
  await openFile(page, "small.png");
  await expect(page).toHaveTitle("Paint - small.png");
  const points: Point[] = [
    [2, 1],
    [0, 0],
  ];
  const small = [8, 5, [0, 255, 0, 255], [0, 0, 255, 255]];
  expect(await shown(page, points)).toEqual(small);
  const save = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  expect(await png(page, save, "small.png", points)).toEqual(small);
  await openFile(page, "800x800.png");
  await expect(page).toHaveTitle("Paint - 800x800.png");
  const corners: Point[] = [
    [0, 0],
    [799, 799],
  ];
  const kept = [800, 800, [0, 128, 0, 255], [255, 0, 0, 255]];
  expect(await shown(page, corners)).toEqual(kept);
  for (const name of ["801x800.png", "invalid.png"]) {
    await openFile(page, name);
    await expect(dialog(page)).toContainText(
      "Could not open /home/guest/Imports/" + name,
    );
    if (name === "801x800.png")
      await expect(dialog(page)).toContainText(
        "Paint opens pictures up to 800x800.",
      );
    await button(page, "OK").click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await shown(page, corners)).toEqual(kept);
    await expect(page).toHaveTitle("Paint - 800x800.png");
  }
});

// host-files.spec.ts R6.b Paint: fixture PNG and canceled picker.
// notes.spec.ts R12.a dirty Ctrl+O waits for the choice.
test("R12.a dirty Open cancels, keeps the draft on picker cancel, or saves it before loading", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  await draw(page, [20, 20]);
  let calls = 0;
  page.on("filechooser", () => calls++);
  await page.keyboard.press("Control+o");
  await expect(dialog(page)).toContainText("Save your picture first?");
  await button(page, "Cancel").click();
  await expect(dialog(page)).toHaveCount(0);
  expect(calls).toBe(0);
  await menu(page, "File", "Open…");
  const canceled = page.waitForEvent("filechooser");
  await button(page, "Don't save").click();
  await (await canceled).setFiles([]);
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await expect(dialog(page)).toHaveCount(0);
  expect(calls).toBe(1);
  await expect(page).toHaveTitle("Paint - untitled *");
  expect(await shown(page, [[20, 20]])).toEqual([320, 200, BLACK]);
  await page.keyboard.press("Control+o");
  await button(page, "Save").click();
  const download = page.waitForEvent("download");
  const picker = page.waitForEvent("filechooser");
  await acceptName(page, "untitled.png", "draft");
  await (await picker).setFiles("tests/fixtures/host/red.png");
  expect(await png(page, download, "draft.png", [[20, 20]])).toEqual([
    320,
    200,
    BLACK,
  ]);
  await expect(page).toHaveTitle("Paint - red.png");
  expect(await shown(page, [[5, 3]])).toEqual([6, 4, RED]);
  expect(calls).toBe(2);
});

// host-files.spec.ts R7.a fresh settings, quick-tools.spec.ts R12.a drawing lost after reload.
// host-styles.spec.ts R14.a system scheme changes keep the drawing.
test("R2.b theme follows the system and direct Close reloads fresh Paint", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await direct(page);
  const line = button(page, "Line").locator(".icon");
  await expect(line).toHaveCSS("background-color", "rgb(255, 241, 232)");
  await menu(page, "View", "Zoom 2x");
  await button(page, "Fill").click();
  await draw(page, [10, 10]);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(line).toHaveCSS("background-color", "rgb(0, 0, 0)");
  expect(await shown(page, [[10, 10]])).toEqual([320, 200, BLACK]);
  await menu(page, "File", "Close");
  const reload = page.waitForEvent(
    "framenavigated",
    (frame) => frame === page.mainFrame(),
  );
  await button(page, "Don't save").click();
  await reload;
  await expect(button(page, "Pencil")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".statusbar span").nth(1)).toHaveText("1x");
  expect(await shown(page, [[10, 10]])).toEqual([320, 200, WHITE]);
});

async function holdEncoder(page: Page) {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.toBlob;
    const held: (() => void)[] = [];
    Object.assign(window, { held });
    HTMLCanvasElement.prototype.toBlob = function (cb, type) {
      real.call(this, (blob) => held.push(() => cb(blob)), type);
    };
  });
  const held = () =>
    page.evaluate(() => (window as unknown as { held: unknown[] }).held.length);
  const release = () =>
    page.evaluate(() =>
      (window as unknown as { held: (() => void)[] }).held.shift()!(),
    );
  return { held, release };
}

// Codex review 019, finding 1: the picture can change while its PNG is encoded.
test("R2.b a stroke during a pending Save stays unsaved, and Close keeps the page", async ({
  page,
}) => {
  const { held, release } = await holdEncoder(page);
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  await draw(page, [10, 10], [40, 10]);
  await menu(page, "File", "Save");
  await acceptName(page, "untitled.png", "mine.png");
  await expect.poll(held).toBe(1);
  await draw(page, [10, 30], [40, 30]);
  await release();
  await expect(page).toHaveTitle("Paint - mine.png *");
  // The same during the Save of the Close question.
  await menu(page, "File", "Close");
  await button(page, "Save").click();
  await expect.poll(held).toBe(1);
  await draw(page, [10, 50], [40, 50]);
  await release();
  await expect(page).toHaveTitle("Paint - mine.png *");
  expect(await shown(page, [[20, 50]])).toEqual([320, 200, BLACK]);
  await menu(page, "File", "Save");
  await expect.poll(held).toBe(1);
  await release();
  await expect(page).toHaveTitle("Paint - mine.png");
});

// Codex review 019, round 2, finding 1. Each change of a cut piece is an edit.
test("R2.b moving or clearing a piece that is already cut marks the picture", async ({
  page,
}) => {
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  await draw(page, [10, 10], [40, 10]);
  await button(page, "Select").click();
  await draw(page, [8, 8], [42, 14]);
  await draw(page, [20, 10], [20, 30]);
  await menu(page, "File", "Save");
  await acceptName(page, "untitled.png", "cut.png");
  await expect(page).toHaveTitle("Paint - cut.png");
  await draw(page, [20, 30], [20, 40]);
  await expect(page).toHaveTitle("Paint - cut.png *");
  await menu(page, "File", "Save");
  await expect(page).toHaveTitle("Paint - cut.png");
  await page.keyboard.press("Delete");
  await expect(page).toHaveTitle("Paint - cut.png *");
});

// Codex review 019, round 2, finding 2.
test("R12.a a second Save waits for the first, so the newest picture is written last", async ({
  page,
}) => {
  const { held, release } = await holdEncoder(page);
  const downloads: string[] = [];
  page.on("download", (d) => downloads.push(d.suggestedFilename()));
  await direct(page);
  await draw(page, [10, 10], [40, 10]);
  await menu(page, "File", "Save");
  await acceptName(page, "untitled.png", "a.png");
  await expect.poll(held).toBe(1);
  await menu(page, "File", "Save");
  await acceptName(page, "untitled.png", "b.png");
  // Encode the newest first, if it did not wait.
  await page.evaluate(async () => {
    const { held } = window as unknown as { held: (() => void)[] };
    await new Promise((r) => setTimeout(r, 200));
    held.pop()!();
  });
  await expect.poll(() => downloads).toEqual(["a.png"]);
  await expect.poll(held).toBe(1);
  await release();
  await expect.poll(() => downloads).toEqual(["a.png", "b.png"]);
  await expect(page).toHaveTitle("Paint - b.png");
});

// Codex review 019, round 2, finding 3: the read of the chosen file can be slow too.
test("R2.b a stroke during the read of the chosen file is kept", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = File.prototype.arrayBuffer;
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    const read = { asked: false, go };
    Object.assign(window, { read });
    File.prototype.arrayBuffer = async function () {
      read.asked = true;
      await gate;
      return real.call(this);
    };
    const decode = window.createImageBitmap;
    window.createImageBitmap = async (source: ImageBitmapSource) => {
      const bmp = await decode(source);
      const close = bmp.close.bind(bmp);
      bmp.close = () => {
        close();
        document.documentElement.dataset.decoded = "";
      };
      return bmp;
    };
  });
  type Read = { read: { asked: boolean; go(): void } };
  await direct(page);
  await openFile(page, "small.png");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Read).read.asked))
    .toBe(true);
  await draw(page, [10, 10], [40, 10]);
  await page.evaluate(() => (window as unknown as Read).read.go());
  await expect(page.locator("html")).toHaveAttribute("data-decoded", "");
  await expect(page).toHaveTitle("Paint - untitled *");
});

// Codex review 019, finding 3.
test("R2.b a slow Open does not replace a newer stroke", async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.createImageBitmap;
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    const state = { decoded: false, go, closed: false };
    Object.assign(window, { state });
    window.createImageBitmap = async (source: ImageBitmapSource) => {
      const bmp = await real(source);
      const close = bmp.close.bind(bmp);
      bmp.close = () => {
        close();
        state.closed = true;
      };
      state.decoded = true;
      await gate;
      return bmp;
    };
  });
  type State = { state: { decoded: boolean; closed: boolean; go(): void } };
  const state = (key: "decoded" | "closed") =>
    page.evaluate((key) => (window as unknown as State).state[key], key);
  await direct(page);
  await menu(page, "View", "Zoom 2x");
  const picker = page.waitForEvent("filechooser");
  await menu(page, "File", "Open…");
  const image = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    return c.toDataURL().split(",")[1];
  });
  await (
    await picker
  ).setFiles({
    name: "small.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  });
  await expect.poll(() => state("decoded")).toBe(true);
  await draw(page, [10, 10], [40, 10]);
  await page.evaluate(() => (window as unknown as State).state.go());
  await expect.poll(() => state("closed")).toBe(true);
  await expect(page).toHaveTitle("Paint - untitled *");
  expect(await shown(page, [[20, 10]])).toEqual([320, 200, BLACK]);
});

const win = (page: Page) => page.locator('[data-win="paint"]');
const frame = (page: Page) => win(page).locator("iframe");
const bar = (page: Page) => win(page).locator(".bar .t");
const start = (page: Page) =>
  win(page).getByRole("button", { name: /^(Tap to )?start Paint$/i });

async function onSheet(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('[data-go="paint"]').click();
  await expect(frame(page)).toBeFocused();
  const app = frame(page).contentFrame();
  await expect(button(app, "Pencil")).toBeFocused();
  await expect(bar(page)).toHaveText("Paint - untitled");
  await expect(frame(page)).toHaveAttribute("title", "Paint");
  // A coarse pointer gets a taller sheet bar. Check the client inside the app.
  expect(
    await app
      .locator(".paint")
      .evaluate((el) => [el.clientWidth, el.clientHeight]),
  ).toEqual([430, 286]);
  return app;
}

// Operate the menus by keyboard even when a header is off the edge of a phone.
async function choose(
  app: FrameLocator,
  header: "File" | "View",
  command: "New…" | "Close" | "Save" | "Zoom 2x",
) {
  await button(app, header).press("ArrowDown");
  const popup = app.getByRole("menu");
  const active = popup.locator(".active .menu-label");
  // The resting pointer can already have marked an item.
  await expect(async () => {
    await popup.press("ArrowDown");
    await expect(active).toHaveText(command, { timeout: 50 });
  }).toPass({ intervals: [0] });
  await popup.press("Enter");
}

async function sheetState(page: Page) {
  return win(page).evaluate(async (el) => {
    await new Promise(requestAnimationFrame);
    const transform = document.getElementById("world")!.style.transform;
    const r = el.getBoundingClientRect();
    return {
      transform,
      z: new DOMMatrix(transform).a,
      box: [r.x, r.y, r.width, r.height],
    };
  });
}

async function sheetZoom(page: Page, z: number) {
  const before = await sheetState(page);
  if (before.z === z) return;
  const canceled = await picture(frame(page).contentFrame()).evaluate(
    (canvas, factor) =>
      !canvas.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          clientX: 215,
          clientY: 155,
          deltaY: -100 * Math.log(factor),
        }),
      ),
    z / before.z,
  );
  expect(canceled).toBe(true);
  await expect.poll(async () => (await sheetState(page)).z).toBeCloseTo(z, 4);
}

async function stroke(page: Page, name = "untitled") {
  const b = (await frame(page).boundingBox())!;
  const x = Math.round(b.x + b.width / 2),
    y = Math.round(b.y + b.height / 2);
  await page.mouse.move(x - 20, y);
  await page.mouse.down();
  await expect(frame(page)).toHaveClass(/\bpressed\b/);
  await page.mouse.move(x + 20, y, { steps: 4 });
  await page.mouse.up();
  await expect(frame(page)).not.toHaveClass(/\bpressed\b/);
  await expect(bar(page)).toHaveText("Paint - " + name + " *");
}

// host-input.spec.ts R18.a Paint: a drag draws without panning or moving the window.
test("R8.a a 40 px drag raises Paint and draws a continuous line while the sheet stays still", async ({
  page,
}) => {
  const app = await onSheet(page);
  await sheetZoom(page, 1);
  await page
    .locator('[data-win="music"] .demo-area')
    .dispatchEvent("pointerdown", {
      pointerType: "mouse",
      isPrimary: true,
      button: 0,
    });
  const above = () =>
    win(page).evaluate(
      (el) =>
        Number(getComputedStyle(el).zIndex) >
        Number(
          getComputedStyle(document.querySelector('[data-win="music"]')!)
            .zIndex,
        ),
    );
  expect(await above()).toBe(false);
  const before = await sheetState(page);
  const clean = await picture(app).evaluate((c: HTMLCanvasElement) =>
    c.toDataURL(),
  );
  await stroke(page);
  await expect.poll(above).toBe(true);
  const line = await picture(app).evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    const ink: number[] = [];
    for (let i = 0; i < data.length; i += 4)
      if (
        data[i] === 0 &&
        data[i + 1] === 0 &&
        data[i + 2] === 0 &&
        data[i + 3] === 255
      )
        ink.push(i / 4);
    return ink;
  });
  expect(line).toHaveLength(41);
  expect(line).toEqual(Array.from({ length: 41 }, (_, i) => line[0] + i));
  expect(await sheetState(page)).toEqual(before);
  await page.keyboard.press("Control+z");
  expect(
    await picture(app).evaluate((c: HTMLCanvasElement) => c.toDataURL()),
  ).toBe(clean);
  await page.keyboard.press("Control+=");
  await expect(app.locator(".statusbar span").nth(1)).toHaveText("2x");
  for (const key of ["ArrowRight", "Home"]) await page.keyboard.press(key);
  expect(await sheetState(page)).toEqual(before);
});

async function closed(page: Page) {
  await expect(frame(page)).toHaveCount(0);
  await expect(win(page).locator("picture img")).toBeVisible();
  await expect(bar(page)).toHaveText("quick paint");
  await expect(start(page)).toBeFocused();
}

// host-proc.spec.ts R10.a dirty Writer and apps-frame.spec.ts R7.a Close with both cancellations.
test("R7.a clean Close, Cancel, canceled name, Don't save and a fresh Start", async ({
  page,
}) => {
  const app = await onSheet(page);
  const close = () => choose(app, "File", "Close");
  await close();
  await closed(page);
  await start(page).press("Enter");
  await expect(button(app, "Pencil")).toBeFocused();
  await sheetZoom(page, 1);
  await stroke(page);
  const pixels = () =>
    picture(app).evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const drawn = await pixels();
  for (const choice of ["Cancel", "Save"]) {
    await close();
    await expect(dialog(app)).toContainText(
      "Save your picture before closing?",
    );
    await button(app, choice).press("Enter");
    if (choice === "Save") {
      await expect(dialog(app).locator("input")).toHaveValue("untitled.png");
      await button(app, "Cancel").press("Enter");
    }
    await expect(dialog(app)).toHaveCount(0);
    await expect(bar(page)).toHaveText("Paint - untitled *");
    expect(await pixels()).toBe(drawn);
  }
  await choose(app, "View", "Zoom 2x");
  await close();
  await button(app, "Don't save").press("Enter");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
  await start(page).press("Enter");
  await expect(app.locator(".statusbar span").nth(1)).toHaveText("1x");
  await expect(bar(page)).toHaveText("Paint - untitled");
  expect(await pixels()).not.toBe(drawn);
});

// Codex review 019, round 2, finding 4: an earlier Save that ends during the question is not its answer.
test("R7.a Don't save leaves no Download link, also when a Save just ended", async ({
  page,
}) => {
  await holdEncoder(page);
  const app = await onSheet(page);
  await sheetZoom(page, 1);
  await stroke(page);
  await choose(app, "File", "Save");
  await acceptName(app, "untitled.png", "early.png");
  const inner = page.frames().find((f) => f.url().endsWith("/apps/paint/"))!;
  const count = () =>
    inner.evaluate(
      () => (window as unknown as { held: unknown[] }).held.length,
    );
  await expect.poll(count).toBe(1);
  await choose(app, "File", "Close");
  await expect(dialog(app)).toContainText("Save your picture before closing?");
  await inner.evaluate(() =>
    (window as unknown as { held: (() => void)[] }).held.shift()!(),
  );
  await expect(bar(page)).toHaveText("Paint - early.png");
  await button(app, "Don't save").press("Enter");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
});

// host-files.spec.ts R6.c and apps-frame.spec.ts R7.a Save on Close leaves the same bytes.
test("R7.a blocked Save on Close leaves the exact PNG under Start until restart", async ({
  page,
}) => {
  const downloads = await blockAutomatic(page);
  const app = await onSheet(page);
  await sheetZoom(page, 1);
  await stroke(page);
  const bytes = await picture(app).evaluate(
    (c: HTMLCanvasElement) =>
      new Promise<number[]>((resolve) =>
        c.toBlob(
          async (blob) =>
            resolve([...new Uint8Array(await blob!.arrayBuffer())]),
          "image/png",
        ),
      ),
  );
  await choose(app, "File", "Close");
  await button(app, "Save").press("Enter");
  await acceptName(app, "untitled.png", "kept");
  await closed(page);
  const link = win(page).getByRole("link", { name: "Download kept.png" });
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.y).toBeGreaterThan(
    (await start(page).boundingBox())!.y,
  );
  expect(downloads).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.press("Enter");
  const file = await pending;
  expect(file.suggestedFilename()).toBe("kept.png");
  expect([...(await readFile(await file.path()))]).toEqual(bytes);
  await start(page).press("Enter");
  await expect(button(app, "Pencil")).toBeFocused();
  await expect(link).toHaveCount(0);

  // A prior Save must not leave a stale download after Don't save.
  await page.keyboard.press("Control+s");
  await acceptName(app, "untitled.png", "previous");
  await expect(bar(page)).toHaveText("Paint - previous.png");
  await stroke(page, "previous.png");
  await choose(app, "File", "Close");
  await button(app, "Don't save").press("Enter");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
});

// Map iframe CSS pixels to the screen independently of Paint's scroll calculation.
function position(canvas: Locator) {
  return canvas.evaluate((el: HTMLCanvasElement) => {
    const frame = window.frameElement;
    const box = frame?.getBoundingClientRect();
    const scale = frame && box ? box.width / frame.clientWidth : 1;
    const r = el.getBoundingClientRect();
    return {
      x: (box?.left ?? 0) + r.left * scale,
      y: (box?.top ?? 0) + r.top * scale,
    };
  });
}

async function panPicture(page: Page, app: App, native: boolean) {
  const canvas = picture(app);
  const view = app.locator(".paint-view");
  const center = await view.evaluate((v) => {
    v.scrollLeft = (v.scrollWidth - v.clientWidth) / 2;
    v.scrollTop = (v.scrollHeight - v.clientHeight) / 2;
    const r = v.getBoundingClientRect();
    const frame = window.frameElement;
    const box = frame?.getBoundingClientRect();
    const scale = frame && box ? box.width / frame.clientWidth : 1;
    return {
      x: r.x + r.width / 2,
      y: r.y + r.height / 2,
      left: box?.left ?? 0,
      top: box?.top ?? 0,
      scale,
    };
  });
  const before = await position(canvas);
  const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const clean = await pixels();
  if (native) {
    const session = await page.context().newCDPSession(page);
    const touch = async (
      type: "touchStart" | "touchMove" | "touchEnd",
      count: number,
      dx = 0,
    ) => {
      await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: Array.from({ length: count }, (_, id) => ({
          id,
          x: center.left + center.x * center.scale + 20 - dx,
          y: center.top + center.y * center.scale + (id ? 15 : -15),
        })),
      });
    };
    await touch("touchStart", 1);
    await expect(app.locator(".paint-cross")).toBeVisible();
    await touch("touchStart", 2);
    await expect(app.locator(".paint-cross")).toBeHidden();
    for (const dx of [10, 20, 30, 40]) await touch("touchMove", 2, dx);
    await touch("touchEnd", 0);
    await session.detach();
  } else {
    // Playwright has no two-contact API outside CDP. Synthetic ids cannot take native capture.
    await canvas.evaluate((el, { x, y, scale }) => {
      el.setPointerCapture = () => {};
      const fingers = (type: string, dx: number) => {
        for (const id of [1, 2])
          el.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerType: "touch",
              pointerId: id,
              isPrimary: id === 1,
              clientX: x + (20 - dx) / scale,
              clientY: y + (id === 1 ? -15 : 15) / scale,
            }),
          );
      };
      fingers("pointerdown", 0);
      for (let n = 1; n <= 40; n++) fingers("pointermove", n);
      fingers("pointerup", 40);
    }, center);
  }
  await expect
    .poll(async () => Math.abs((await position(canvas)).x - before.x + 40))
    .toBeLessThanOrEqual(2);
  expect(Math.abs((await position(canvas)).y - before.y)).toBeLessThanOrEqual(
    2,
  );
  expect(await pixels()).toBe(clean);
}

// compact-quick-tools-paint.spec.ts R5.a two fingers move the picture, pixels and sheet stay.
for (const zoom of [0.6, 1]) {
  test(
    "R2.b two fingers move the picture 40 screen px at sheet zoom " + zoom,
    async ({ page, browserName, hasTouch }) => {
      const app = await onSheet(page);
      await choose(app, "File", "New…");
      const large = app.getByRole("radio", { name: "640 × 400" });
      await large.press("Space");
      await expect(large).toBeChecked();
      await button(app, "OK").press("Enter");
      await expect.poll(() => shown(app)).toEqual([640, 400]);
      await choose(app, "View", "Zoom 2x");
      await expect(picture(app)).toHaveCSS("width", "1280px");
      await sheetZoom(page, zoom);
      const before = await sheetState(page);
      await panPicture(page, app, browserName === "chromium" && hasTouch);
      expect(await sheetState(page)).toEqual(before);
    },
  );
}

test("R2.b pan also follows the fingers when the app page itself scales down", async ({
  page,
  browserName,
  hasTouch,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await direct(page);
  await menu(page, "View", "Zoom 4x");
  expect(await page.locator("main").evaluate((el) => el.clientWidth)).toBe(430);
  await panPicture(page, page, browserName === "chromium" && hasTouch);
});
