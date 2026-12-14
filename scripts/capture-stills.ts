// 017 R16: run with node scripts/capture-stills.ts after npm run preview.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { URL } from "node:url";
import { parseArgs } from "node:util";
import { chromium, expect, type Locator, type Page } from "@playwright/test";

// Assumption 1: id, w and demoH from src/sheet/layout.ts, without a src import.
// The demo area is w - 4 wide: the window has 2 px side borders (sheet.css).
const windows = [
  ["castlesiege", 620, 427],
  ["castlewars", 600, 314],
  ["pentimento", 600, 404],
  ["instacad", 560, 364],
  ["crawler", 680, 265],
  ["insider", 680, 320],
  ["paint", 434, 313],
  ["music", 556, 311],
  ["notes", 424, 327],
] as const;
const limit = 60 * 1024;
const output = join(import.meta.dirname, "..", "site", "public", "stills");

async function ready(id: string, win: Locator, area: Locator) {
  switch (id) {
    case "castlewars":
      await expect(area.locator(".cw-state")).toHaveJSProperty("hidden", true);
      return;
    case "pentimento":
      // Only Run puts the sample text on its own layer.
      await area.getByRole("button", { name: "Run the agent" }).click();
      await expect(area.locator(".cmd")).toContainText("done: 2 layers");
      return;
    case "instacad":
      await area
        .locator("video[poster]")
        .evaluate(async (v: HTMLVideoElement) => {
          const poster = new Image();
          poster.src = v.poster;
          await poster.decode();
        });
      return;
    case "crawler":
      await expect(area.locator(".col li:nth-child(14)")).toHaveCount(4);
      return;
    case "insider":
      await expect(win.locator(".ins-t")).toHaveText("t = 159h of 160h");
      await expect(area.locator(".flags > div:visible")).toHaveCount(4);
      // The static HTML already has the final hour and flags. Check the paint too.
      await expect
        .poll(() =>
          area
            .locator("canvas")
            .evaluate(
              (c: HTMLCanvasElement) =>
                c.getContext("2d")!.getImageData(0, 0, 1, 1).data[3],
            ),
        )
        .toBe(255);
      return;
  }

  await expect(area).toHaveAttribute("data-host", "running");
  await expect(area.getByRole("menubar")).toBeVisible();
  switch (id) {
    case "castlesiege":
      await expect(area.locator(".cs-cell")).toHaveCount(63);
      await expect(area.locator(".cs-turn")).toHaveText("Your move (White).");
      break;
    case "paint":
      await expect(
        area.locator('.paint-canvas[width="320"][height="200"]'),
      ).toBeVisible();
      break;
    case "music":
      await expect(win.locator(".bar .t")).toHaveText(/^Music - demo\.trk/);
      await expect(
        area.getByRole("button", { name: "Play", exact: true }),
      ).toBeEnabled();
      break;
    case "notes":
      await expect(area.locator("textarea")).toHaveValue("");
      break;
  }
}

async function capture(
  page: Page,
  [id, winW, demoH]: (typeof windows)[number],
) {
  const w = winW - 4;
  const win = page.locator(`[data-win="${id}"]`);
  const area = win.locator(".demo-area");
  await page.locator(`[data-go="${id}"]`).click();
  await ready(id, win, area);
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    await document.fonts.ready;
  });

  // A fractional top makes an element screenshot include an extra pixel row.
  const clip = await area.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: Math.round(x), y: Math.round(y), width, height };
  });
  if (clip.width !== w || clip.height !== demoH)
    throw new Error(
      `${id}: demo is ${clip.width}x${clip.height}, expected ${w}x${demoH}`,
    );

  for (let quality = 80; quality >= 40; quality -= 5) {
    const jpg = await page.screenshot({ type: "jpeg", quality, clip });
    if (jpg.length > limit) continue;
    const [width, height] = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${data}`;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, jpg.toString("base64"));
    if (width !== w || height !== demoH)
      throw new Error(
        `${id}: JPEG is ${width}x${height}, expected ${w}x${demoH}`,
      );
    return { id, width, height, quality, jpg };
  }
  throw new Error(`${id}: JPEG exceeds ${limit} bytes at quality 40`);
}

const { values } = parseArgs({
  options: { url: { type: "string", default: "http://localhost:4173" } },
});
const base = new URL(values.url);
if (
  !["http:", "https:"].includes(base.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
)
  throw new Error("--url must point to a localhost preview");

mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
try {
  // Leave no partial set if a demo fails to load.
  const stills = [];
  // Both themes: the page shows <id>-dark.jpg under prefers-color-scheme: dark.
  for (const [scheme, suffix] of [
    ["light", ""],
    ["dark", "-dark"],
  ] as const) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: scheme,
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    await page.route(
      (url) => url.origin !== base.origin,
      (route) => route.abort(),
    );
    await page.goto(base.href);
    await expect(page.locator("#world")).toHaveCSS(
      "transform",
      "matrix(1, 0, 0, 1, 0, 0)",
    );
    for (const slot of windows)
      stills.push({ ...(await capture(page, slot)), suffix });
    await page.close();
  }
  for (const { id, suffix, width, height, quality, jpg } of stills) {
    writeFileSync(join(output, `${id}${suffix}.jpg`), jpg);
    console.log(
      `${id}${suffix} ${width}x${height} quality ${quality} ${jpg.length} bytes`,
    );
  }
} finally {
  await browser.close();
}
