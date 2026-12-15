// Line references below follow tests/e2e/castlewars.spec.ts (005).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { countReads } from "./layout-reads";

const units = [
  "swordsman",
  "spearman",
  "hammerman",
  "archer",
  "knight",
  "wizard",
];
const animations = ["idle", "walk", "attack", "victory", "death"];
const pngs = units.map((unit) => "/castlewars/" + unit + ".png");
const knight = "**/castlewars/knight.png";

// Read the export independently of the frame generator.
const art = units.map((unit) => {
  const file = join(
    import.meta.dirname,
    "../../site/art/castlewars",
    unit + ".json",
  );
  const data = JSON.parse(readFileSync(file, "utf8")) as {
    frames: Record<string, { duration: number }>;
    meta: { frameTags: { name: string; from: number; to: number }[] };
  };
  return {
    unit,
    durations: Object.values(data.frames).map((frame) => frame.duration),
    tags: Object.fromEntries(data.meta.frameTags.map((tag) => [tag.name, tag])),
  };
});

interface Draw {
  time: number;
  unit: string;
  frame: number;
}

const win = (page: Page) => page.locator('[data-win="castlewars"]');
const button = (page: Page, name: string) =>
  win(page).getByRole("button", { name, exact: true });
const loaded = (page: Page) =>
  expect(win(page).locator(".demo-ready .cw-state[hidden]")).toBeAttached();
const camera = (page: Page) =>
  page.locator("#world").evaluate((el) => el.style.transform);
const draws = (page: Page) =>
  page.evaluate(() => (window as Window & { draws?: Draw[] }).draws!);
const drawn = async (page: Page) => (await draws(page)).length;
const sprites = (requests: string[]) =>
  requests.filter((path) => path.startsWith("/castlewars/"));
const urls = (page: Page) =>
  win(page)
    .locator(".demo-area template")
    .evaluate((t) => [t.dataset.js!, t.dataset.css!]);

async function firstFrames(page: Page, name: string) {
  const last = (await draws(page)).slice(-6);
  expect(last.map((d) => [d.unit, d.frame])).toEqual(
    art.map(({ unit, tags }) => [unit, tags[name].from]),
  );
}

async function pan(page: Page, deltaX: number) {
  await page.locator("#vp").evaluate((vp, deltaX) => {
    vp.dispatchEvent(new WheelEvent("wheel", { deltaX }));
  }, deltaX);
  await page.clock.runFor(16);
}

async function project(page: Page) {
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('[data-go="castlewars"]').click();
  await expect(win(page)).toBeFocused();
}

async function open(page: Page, where: "far" | "project" = "project") {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    requests.push(url.pathname + url.search);
  });
  const start = Date.UTC(2026, 11, 14);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.addInitScript((where) => {
    // 018 R3.a: pan after the sheet module runs, before load can start the demo.
    if (where === "far")
      document.addEventListener("DOMContentLoaded", () => {
        document
          .getElementById("vp")!
          .dispatchEvent(new WheelEvent("wheel", { deltaX: -3000 }));
      });
    const draws: Draw[] = [];
    Object.assign(window, { draws });
    const raw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...args: unknown[]
    ) {
      const image = args[0];
      if (image instanceof HTMLImageElement && args.length === 9) {
        const match = /\/castlewars\/(\w+)\.png$/.exec(
          new URL(image.src).pathname,
        );
        if (match)
          draws.push({
            time: performance.now(),
            unit: match[1],
            frame: (args[1] as number) / (args[3] as number),
          });
      }
      return Reflect.apply(raw, this, args);
    } as typeof raw;
  }, where);
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(16);
  if (where === "project") {
    await project(page);
    await page.clock.runFor(32);
  }
  return requests;
}

// 005 R1, line 245.
test("018 R1, R7 names, controls, footer and both themes", async ({ page }) => {
  await open(page);
  await loaded(page);
  const target = win(page);
  await expect(target.locator("[data-live], .cover, .done")).toHaveCount(0);
  await expect(target.getByRole("group", { name: "Animation" })).toBeVisible();
  for (const a of animations)
    await expect(button(page, a)).toHaveAttribute(
      "aria-pressed",
      String(a === "idle"),
    );
  await expect(button(page, "pause")).toBeVisible();
  const canvas = target.locator("canvas");
  await expect(canvas).toHaveAccessibleName("Castle Wars unit animations");
  const names = target.locator(".cw-units");
  await expect(names).toHaveText(
    "Top row: swordsman, spearman, hammerman · bottom row: archer, knight, wizard",
  );
  const c = (await canvas.boundingBox())!;
  const n = (await names.boundingBox())!;
  expect(n.y).toBeGreaterThanOrEqual(c.y + c.height - 0.5);
  const footer = (await target.locator(".wfoot").boundingBox())!;
  expect(n.y + n.height).toBeLessThanOrEqual(footer.y + 0.5);
  await expect(target.locator(".cw-info")).toHaveText("idle");
  await button(page, "walk").click();
  await expect(target.locator(".cw-info")).toHaveText("walk");
  await expect(button(page, "idle")).toHaveAttribute("aria-pressed", "false");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const dark = colorScheme === "dark";
    await expect(button(page, "walk")).toHaveCSS(
      "background-color",
      dark ? "rgb(255, 119, 168)" : "rgb(126, 37, 83)",
    );
    await expect(names).toHaveCSS(
      "color",
      dark ? "rgb(194, 195, 199)" : "rgb(95, 87, 79)",
    );
  }
});

// 005 R1.a, line 267.
test("018 R1 each tag loops all six units at their own JSON durations", async ({
  page,
}) => {
  await open(page);
  await loaded(page);
  for (const a of animations) {
    const before = await drawn(page);
    await button(page, a).click();
    await expect(button(page, a)).toHaveAttribute("aria-pressed", "true");
    const loops = art.map(({ tags, durations }) =>
      durations
        .slice(tags[a].from, tags[a].to + 1)
        .reduce((sum, ms) => sum + ms, 0),
    );
    await page.clock.runFor(2 * Math.max(...loops) + 50);
    const log = (await draws(page)).slice(before);
    for (const { unit, tags, durations } of art) {
      const { from, to } = tags[a];
      const length = to - from + 1;
      const changes = log
        .filter((d) => d.unit === unit)
        .filter((d, i, all) => !i || d.frame !== all[i - 1].frame);
      expect(changes.length, unit + " " + a).toBeGreaterThanOrEqual(
        2 * length + 1,
      );
      changes.forEach(({ frame, time }, i) => {
        expect(frame, unit + " " + a).toBe(from + (i % length));
        if (i) {
          const prev = changes[i - 1];
          expect(time - prev.time).toBe(durations[prev.frame]);
        }
      });
    }
  }
});

// 005 R1.b, line 299.
test("018 R1 at 160% the canvas keeps sharp pixels", async ({ page }) => {
  await open(page);
  await loaded(page);
  for (let i = 0; i < 6; i++) await page.locator("#zIn").click();
  await page.clock.runFor(16);
  await expect(page.locator("#zPct")).toHaveText("160%");
  const canvas = win(page).locator("canvas");
  await expect(canvas).toHaveCSS("image-rendering", "pixelated");
  expect(
    await canvas.evaluate(
      (el: HTMLCanvasElement) => el.getContext("2d")!.imageSmoothingEnabled,
    ),
  ).toBe(false);
});

async function openFar(page: Page) {
  const requests = await open(page, "far");
  const paths = await urls(page);
  expect(paths[0]).toMatch(/^\/assets\/.+\.js$/);
  expect(paths[1]).toMatch(/^\/assets\/.+\.css$/);
  const assets = () =>
    requests
      .filter((p) => paths.includes(p) || p.startsWith("/castlewars/"))
      .sort();
  const left = (await win(page).boundingBox())!.x;
  const edge = page.viewportSize()!.width * 1.5;
  expect(left).toBeGreaterThan(edge);
  await expect(win(page).locator(".demo-state, .demo-body")).toHaveCount(0);
  expect(assets()).toEqual([]);
  return {
    distance: left - edge,
    assets,
    expected: [...paths, ...pngs].sort(),
  };
}

// 005 R3.a, line 319. Now the JS and CSS must wait too.
test("018 R3.a loads both chunks and six sheets once, near but still unseen", async ({
  page,
}) => {
  const { distance, assets, expected } = await openFar(page);
  await pan(page, distance - 2);
  await expect(win(page).locator(".demo-state, .demo-body")).toHaveCount(0);
  expect(assets()).toEqual([]);
  await pan(page, 4);
  await loaded(page);
  await expect(win(page)).not.toBeInViewport();
  await expect.poll(assets).toEqual(expected);
  // R4: advance past two idle ticks while the window is still unseen.
  await page.clock.runFor(1000);
  expect(await drawn(page)).toBe(6);
  await page.clock.resume();
  await project(page);
  await expect(win(page)).toBeInViewport();
  await expect.poll(() => drawn(page)).toBeGreaterThan(6);
  expect(assets()).toEqual(expected);
});

// 005 R3.a, lines 352 and 371. 018 R3 does not order requests against camera paint.
for (const method of ["project", "focus"]) {
  test(`018 R3, R9 ${method} from far loads once and keeps focus`, async ({
    page,
  }) => {
    const { assets, expected } = await openFar(page);
    await page.clock.resume();
    if (method === "focus") await win(page).focus();
    else await project(page);
    await expect(win(page)).toBeFocused();
    await loaded(page);
    await expect(win(page)).toBeInViewport();
    await expect(win(page)).toBeFocused();
    await expect.poll(assets).toEqual(expected);
  });
}

// 005 R3.a, line 392, plus 018 R6.
test("018 R3, R6 repeated activation, Expand and Restore keep one canvas and one handler", async ({
  page,
}) => {
  const requests = await open(page);
  await loaded(page);
  const target = win(page);
  const canvas = await target.locator("canvas").elementHandle();
  await button(page, "walk").click();
  await button(page, "pause").click();
  const n = await drawn(page);
  await project(page);
  await page.clock.runFor(32);
  for (const role of ["dialog", "region"]) {
    await target.locator(".expand").click();
    await expect(target).toHaveAttribute("role", role);
    await expect(target).not.toHaveClass(/\bresizing\b/);
    await page.clock.runFor(1000);
    expect(
      await canvas!.evaluate(
        (el) => el === document.querySelector('[data-win="castlewars"] canvas'),
      ),
    ).toBe(true);
    await expect(button(page, "walk")).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "resume")).toBeVisible();
    await expect(target.locator(".cw-info")).toHaveText("walk");
    if (role === "dialog") {
      await expect(target.locator(".wfoot")).toBeInViewport({ ratio: 0.99 });
      await expect(button(page, "resume")).toBeInViewport({ ratio: 0.99 });
    }
  }
  expect(await drawn(page)).toBe(n);
  await button(page, "attack").click();
  expect(await drawn(page)).toBe(n + 6);
  await button(page, "resume").click();
  await page.clock.runFor(200);
  expect(await drawn(page)).toBe(n + 12);
  expect(sprites(requests)).toHaveLength(6);
});

// 018 R6: exercise T1's popover rule with real draws, including a different window.
test("018 R6 Castle Wars continues when expanded and stops behind another window", async ({
  page,
}) => {
  await open(page);
  await loaded(page);
  await page.locator("#zFit").click();
  await page.clock.runFor(32);
  const target = win(page);
  const other = page.locator('[data-win="castlesiege"]');
  for (const expanded of [target, other]) {
    const expand = expanded.locator(".expand");
    await expand.click();
    await expect(expanded).toHaveAttribute("role", "dialog");
    await expect(expanded).not.toHaveClass(/\bresizing\b/);
    const n = await drawn(page);
    await page.clock.runFor(1000);
    if (expanded === target) expect(await drawn(page)).toBeGreaterThan(n);
    else expect(await drawn(page)).toBe(n);
    await expand.click();
    await expect(expanded).toHaveAttribute("role", "region");
    await expect(expanded).not.toHaveClass(/\bresizing\b/);
    const restored = await drawn(page);
    await page.clock.runFor(1000);
    expect(await drawn(page)).toBeGreaterThan(restored);
  }
});

// 005 R1, line 428. The 018 R3 fallback is the still with its alt text.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("018 R3 the still remains and there are no live controls", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(win(page).locator("picture img")).toBeVisible();
    await expect(win(page).locator(".cw, canvas, .demo-state")).toHaveCount(0);
  });
});

// 005 late stylesheet, line 444. Under 018 the page finishes loading before any demo request.
test("018 R3.a a late stylesheet and a held PNG leave the start view usable", async ({
  page,
  browserName,
}) => {
  let releaseCss!: () => void;
  let releaseImage!: () => void;
  const css = new Promise<void>((done) => (releaseCss = done));
  const image = new Promise<void>((done) => (releaseImage = done));
  await page.route("**/assets/*.css", async (route) => {
    await css;
    await route.continue();
  });
  // At 761 px the window starts offscreen and the lazy still can arrive after the demo.
  // WebKit can make the load event wait for that still, so holding it there blocks this test.
  const held =
    browserName === "webkit" ? [knight] : [knight, "**/stills/castlewars*.jpg"];
  for (const path of held)
    await page.route(path, async (route) => {
      await image;
      await route.continue();
    });
  const script = page.waitForEvent(
    "requestfinished",
    (r) => r.resourceType() === "script",
  );
  await page.goto("/", { waitUntil: "commit" });
  await script;
  releaseCss();
  await page.waitForLoadState("load");
  await expect(win(page).getByText("Loading units…")).toBeVisible();
  await expect(page.locator('[data-win="castlesiege"]')).toBeInViewport();
  const before = await camera(page);
  expect(before).toContain("scale(");
  const paths = await urls(page);
  releaseImage();
  await loaded(page);
  expect(await camera(page)).toBe(before);
  const times = await page.evaluate(
    (assets) => {
      const nav = performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming;
      return performance
        .getEntriesByType("resource")
        .filter((e) => assets.includes(new URL(e.name).pathname))
        .map((e) => e.startTime - nav.loadEventEnd);
    },
    [...paths, ...pngs],
  );
  expect(times).toHaveLength(8);
  expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
});

// 005 R5.a, line 528.
test("018 R3.b the still and real controls remain until all six sheets decode", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((done) => (release = done));
  await page.route(knight, async (route) => {
    await gate;
    await route.continue();
  });
  await open(page);
  const target = win(page);
  const still = target.locator("picture img");
  await expect(target.getByText("Loading units…")).toBeVisible();
  await expect(still).toBeVisible();
  const footer = await target.locator(".wfoot").boundingBox();
  await button(page, "walk").click();
  await expect(button(page, "walk")).toHaveAttribute("aria-pressed", "true");
  expect(await drawn(page)).toBe(0);
  release();
  await loaded(page);
  await expect(still).toBeHidden();
  expect(await target.locator(".wfoot").boundingBox()).toEqual(footer);
  await firstFrames(page, "walk");
  await page.clock.runFor(1000);
  expect(await drawn(page)).toBeGreaterThan(6);
});

// 005 R5.a, line 551. Check this demo's cadence independently of other demo timers.
test("018 R3 one failed sheet keeps the still and the frame retries the demo once", async ({
  page,
  errors,
}) => {
  await page.route(
    knight,
    (route) => route.fulfill({ status: 500, body: "" }),
    { times: 1 },
  );
  const requests = await open(page);
  const target = win(page);
  const retry = button(page, "Retry");
  const still = target.locator("picture img");
  const error = target.locator(".demo-state [role=status]");
  await expect(error).toHaveText("Couldn’t load the demo.");
  await expect(error).toBeVisible();
  await expect(target.locator(".demo-ready, .cw")).toHaveCount(0);
  await expect(still).toBeVisible();
  await expect(retry).toBeVisible();
  const before = await camera(page);
  await page.locator("#zIn").click();
  await page.clock.runFor(1000);
  expect(await camera(page)).not.toBe(before);
  expect(await drawn(page)).toBe(0);
  await project(page);
  await page.clock.runFor(32);
  // Count the second set of decodes even if the browser reuses successful responses.
  const decoded = await page.evaluateHandle(() => {
    const paths: string[] = [];
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      const path = new URL(this.src).pathname;
      if (path.startsWith("/castlewars/")) paths.push(path);
      return decode.call(this);
    };
    return paths;
  });
  await retry.focus();
  await page.keyboard.press("Enter");
  await loaded(page);
  await expect(retry).toBeHidden();
  await expect(still).toBeHidden();
  await expect(target).toBeFocused();
  expect((await decoded.jsonValue()).sort()).toEqual([...pngs].sort());
  expect([...new Set(sprites(requests))].sort()).toEqual([...pngs].sort());
  expect(requests.filter((p) => p === "/castlewars/knight.png")).toHaveLength(
    2,
  );
  for (const path of await urls(page)) {
    expect(requests.filter((p) => p === path)).toHaveLength(1);
    expect(requests.filter((p) => p === path + "?retry=1")).toHaveLength(1);
  }
  expect(await drawn(page)).toBe(6);
  await firstFrames(page, "idle");
  await page.clock.runFor(1600);
  const log = await draws(page);
  for (const unit of units) {
    const times = log
      .filter((d) => d.unit === unit)
      .map((d) => d.time - log[0].time);
    expect(times).toEqual([0, 400, 800, 1200, 1600]);
  }
  const failed = errors.findIndex((e) => /status of 500/.test(e));
  if (failed >= 0) errors.splice(failed, 1);
});

async function hide(page: Page, hidden: boolean) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", {
      value: hidden,
      configurable: true,
    });
    Object.defineProperty(document, "visibilityState", {
      value: hidden ? "hidden" : "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

// 005 R4.a, lines 595, 624, 641 and 655.
for (const reason of ["pan", "tab"]) {
  for (const paused of [false, true]) {
    test(
      "018 R4 " +
        reason +
        " preserves " +
        (paused ? "Pause" : "the remaining frame time"),
      async ({ page }) => {
        await open(page);
        await loaded(page);
        await button(page, "idle").click();
        await page.clock.runFor(550);
        const before = (await draws(page)).slice(-6);
        expect(before.map((d) => d.frame)).toEqual([1, 1, 1, 1, 1, 1]);
        if (paused) await button(page, "pause").click();
        if (reason === "pan") {
          await pan(page, 3000);
          await expect(win(page)).not.toBeInViewport();
        } else await hide(page, true);
        const n = await drawn(page);
        await page.clock.runFor(2000);
        expect(await drawn(page)).toBe(n);
        if (reason === "pan") {
          await pan(page, -3000);
          await expect(win(page)).toBeInViewport();
        } else await hide(page, false);
        if (paused) {
          await page.clock.runFor(1000);
          expect(await drawn(page)).toBe(n);
          await button(page, "resume").click();
        }
        await page.clock.runFor(200);
        expect(await drawn(page)).toBe(n);
        await page.clock.runFor(60);
        expect(await drawn(page)).toBe(n + 6);
        await firstFrames(page, "idle");
      },
    );
  }
}

// 005 window moves, lines 680 and 715. Home moves only the window. Reset restores the camera.
test("018 R4 Home sends the window out of view and Reset resumes it", async ({
  page,
}) => {
  test.skip(
    page.viewportSize()!.width !== 1280,
    "Desktop start view includes Castle Wars",
  );
  await open(page);
  await loaded(page);
  for (let i = 0; i < 10; i++) await page.keyboard.press("Alt+ArrowLeft");
  await page.clock.runFor(32);
  const box = (await win(page).boundingBox())!;
  await pan(page, box.x - 1140);
  await expect(win(page)).toBeInViewport();
  const at = await camera(page);
  const bar = (await win(page).locator(".bar").boundingBox())!;
  await page.mouse.dblclick(bar.x + 60, bar.y + bar.height / 2);
  await page.clock.runFor(16);
  expect(await camera(page)).toBe(at);
  await expect(win(page)).not.toBeInViewport();
  const n = await drawn(page);
  await page.clock.runFor(2000);
  expect(await drawn(page)).toBe(n);
  await page.locator("#reset").click();
  await page.clock.runFor(1000);
  await expect(win(page)).toBeInViewport();
  expect(await drawn(page)).toBeGreaterThan(n);
});

test("018 R4.b the running demo reads no layout on a tick", async ({
  page,
}) => {
  await open(page);
  await loaded(page);
  await page.clock.runFor(64);
  const n = await drawn(page);
  const reads = await countReads(page);
  await page.clock.runFor(2000);
  expect(await reads.jsonValue()).toEqual([]);
  expect(await drawn(page)).toBeGreaterThan(n);
});

// 005 R8.a, line 790.
test("018 R5, R9 Enter and Space keep focus, and a mouse move cancels without panning", async ({
  page,
}) => {
  await open(page);
  await loaded(page);
  const target = win(page);
  await button(page, "walk").focus();
  await page.keyboard.press("Tab");
  const attack = button(page, "attack");
  await expect(attack).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(attack).toBeFocused();
  await expect(attack).toHaveAttribute("aria-pressed", "true");
  await expect(target.locator(".cw-info")).toHaveText("attack");
  await firstFrames(page, "attack");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(button(page, "victory")).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(32);
  const pos = await target.boundingBox();
  const at = await camera(page);
  const b = (await button(page, "death").boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await page.clock.runFor(500);
  await expect(button(page, "victory")).toHaveAttribute("aria-pressed", "true");
  expect(await camera(page)).toBe(at);
  expect(await target.boundingBox()).toEqual(pos);
});

// 018 R5: one tap is one press even on the unexpanded sheet.
test("018 R5 a touch tap selects an animation exactly once", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  await open(page);
  await loaded(page);
  const n = await drawn(page);
  await button(page, "walk").tap();
  await expect(button(page, "walk")).toHaveAttribute("aria-pressed", "true");
  expect(await drawn(page)).toBe(n + 6);
  await firstFrames(page, "walk");
});

// 005 control press, line 845. Use fixed event timestamps as in camera.spec.ts.
test("018 R5 pressing a demo button stops a glide", async ({ page }) => {
  await open(page);
  await loaded(page);
  await page.mouse.move(210, 8);
  await page.evaluate(() => {
    for (const [type, value] of [
      ["pointerdown", 0],
      ["pointermove", 40],
      ["pointerup", 44],
    ] as const)
      window.addEventListener(
        type,
        (e) => Object.defineProperty(e, "timeStamp", { value }),
        { capture: true, once: true },
      );
  });
  await page.mouse.down();
  await page.mouse.move(250, 8);
  await page.mouse.up();
  await page.clock.runFor(32);
  const moving = await camera(page);
  await page.clock.runFor(16);
  const stopped = await camera(page);
  expect(stopped).not.toBe(moving);
  await button(page, "walk").click();
  await expect(button(page, "walk")).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(500);
  expect(await camera(page)).toBe(stopped);
});

async function motion(page: Page, reduce: boolean) {
  await page.evaluate(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    Object.assign(window, {
      changed: new Promise<void>((resolve) =>
        m.addEventListener("change", () => resolve(), { once: true }),
      ),
    });
  });
  await page.emulateMedia({
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  await page.evaluate(
    () => (window as Window & { changed?: Promise<void> }).changed,
  );
}

// tests/e2e/wip-motion.spec.ts:138,159,170,183.
test("018 R7 every unit stays at its first frame on load and a live preference change", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await loaded(page);
  await firstFrames(page, "idle");
  for (const a of animations) {
    await button(page, a).click();
    await firstFrames(page, a);
    const n = await drawn(page);
    await page.clock.runFor(1000);
    expect(await drawn(page)).toBe(n);
  }
  await button(page, "pause").click();
  const n = await drawn(page);
  await motion(page, false);
  await page.clock.runFor(1000);
  expect(await drawn(page)).toBe(n);
  await button(page, "resume").click();
  await button(page, "walk").click();
  await page.clock.runFor(200);
  expect((await draws(page)).slice(-6).every((d) => d.frame > 2)).toBe(true);
  await motion(page, true);
  await firstFrames(page, "walk");
  const stopped = await drawn(page);
  await page.clock.runFor(1000);
  expect(await drawn(page)).toBe(stopped);
});
