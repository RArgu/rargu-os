import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { countReads } from "./layout-reads";

// Each routed URL is a separate ES module. The counters survive show(false).
const counter = `
let counts, frame;
function tick() {
  counts.ticks++;
  frame = requestAnimationFrame(tick);
}
export async function mount(area) {
  counts = area.closest("[data-win]").dataset;
  counts.mounts = Number(counts.mounts || 0) + 1;
  counts.ticks = 0;
  counts.shows = "";
  const button = area.querySelector("button");
  button.hidden = false;
  button.onclick = () => counts.presses = Number(counts.presses || 0) + 1;
  if (area.hasAttribute("data-wait"))
    await new Promise(resolve => area.addEventListener("draw", resolve, { once: true }));
}
export function show(seen) {
  counts.shows += seen ? "1" : "0";
  cancelAnimationFrame(frame);
  if (seen) frame = requestAnimationFrame(tick);
}
export function unmount() {
  cancelAnimationFrame(frame);
}
`;
const style = `
.demo-body { overflow: hidden; --fixture: loaded; }
.demo-body .ic-stage { display: none; }
.demo-body .ic-run { position: absolute; right: 10px; bottom: 10px; }
`;

const win = (page: Page, id: string) => page.locator(`[data-win="${id}"]`);
const ticks = async (target: Locator) =>
  Number(await target.getAttribute("data-ticks"));
const frame = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));

async function open(page: Page, ids: string[], waitForDraw?: string) {
  // As in touch.spec.ts, register before the sheet's module runs.
  await page.addInitScript(
    ({ ids, waitForDraw }) => {
      document.addEventListener("readystatechange", () => {
        if (document.readyState !== "interactive") return;
        for (const id of ids) {
          const template = document.querySelector<HTMLTemplateElement>(
            `[data-win="${id}"] .demo-area > template`,
          )!;
          template.dataset.js = `/fixture/${id}.js`;
          template.dataset.css = `/fixture/${id}.css`;
          if (id === waitForDraw)
            template.content.firstElementChild!.setAttribute("data-wait", "");
        }
      });
    },
    { ids, waitForDraw },
  );
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/fixture/"))
      requests.push(url.pathname.slice("/fixture/".length) + url.search);
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  return requests;
}

test.beforeEach(async ({ page }) => {
  await page.route("**/fixture/**", (route) => {
    const js = new URL(route.request().url()).pathname.endsWith(".js");
    return route.fulfill({
      contentType: js ? "text/javascript" : "text/css",
      body: js ? counter : style,
    });
  });
});

async function go(page: Page, id: string) {
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator(`[data-go="${id}"]`).click();
  await expect(win(page, id)).toBeFocused();
  await frame(page);
}

async function holdChunk(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/fixture/instacad.js", async (route) => {
    await gate;
    await route.fallback();
  });
  return release;
}

// Follows tests/e2e/castlewars.spec.ts R3.a, now with a separate chunk per demo.
test("018 R3.a only near windows load after load, including a window just beyond the view", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 start view");
  const near = ["castlewars", "pentimento", "crawler", "insider"];
  const requests = await open(page, [...near, "instacad"]);
  for (const id of near)
    await expect(win(page, id)).toHaveAttribute("data-mounts", "1");
  expect([...requests].sort()).toEqual(
    near.flatMap((id) => [id + ".js", id + ".css"]).sort(),
  );
  const timings = await page.evaluate(() => {
    const nav = performance.getEntriesByType(
      "navigation",
    )[0] as PerformanceNavigationTiming;
    return performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("/fixture/"))
      .map((e) => e.startTime - nav.loadEventEnd);
  });
  expect(timings).toHaveLength(8);
  for (const delay of timings) expect(delay).toBeGreaterThanOrEqual(0);
  await expect(win(page, "pentimento")).toHaveAttribute("data-shows", "0");

  const far = win(page, "instacad");
  const distance =
    (await far.boundingBox())!.x - 1.5 * page.viewportSize()!.width;
  expect(distance).toBeGreaterThan(0);
  await pan(page, distance);
  await expect(far.locator(".demo-state")).toHaveCount(0);
  expect(requests).toHaveLength(8); // touching the Near edge is not overlap.
  await pan(page, 1);
  await expect(far).toHaveAttribute("data-shows", "0");
  expect(requests.slice(8).sort()).toEqual(["instacad.css", "instacad.js"]);
  await expect(far).not.toBeInViewport();
});

async function geometry(target: Locator) {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const footer = el.querySelector(".wfoot")!.getBoundingClientRect();
    const scale = new DOMMatrix(
      document.getElementById("world")!.style.transform,
    ).a;
    const controls = [...el.querySelectorAll("button")]
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width);
    for (const r of [footer, ...controls]) {
      if (
        r.left < box.left - 1 ||
        r.right > box.right + 1 ||
        r.top < box.top - 1 ||
        r.bottom > box.bottom + 1
      )
        throw new Error("Control or footer outside the window");
    }
    return [box.height, footer.top - box.top, footer.height].map((n) =>
      Math.round(n / scale),
    );
  });
}

// Follows tests/e2e/castlewars.spec.ts R5.a (held load, still through the first draw).
test("018 R3.b the still and footer stay in place through import and asynchronous mount", async ({
  page,
}) => {
  const release = await holdChunk(page);
  const requests = await open(page, ["instacad"], "instacad");
  const target = win(page, "instacad");
  const before = await geometry(target);
  await go(page, "instacad");
  await expect.poll(() => requests).toContain("instacad.js");
  const still = target.locator(".demo-area > picture:first-child img");
  const state = target.locator(".demo-state");
  await expect(still).toBeVisible();
  await expect(state).toHaveText("Loading…");
  await expect(state).toBeVisible();
  expect(await geometry(target)).toEqual(before);
  release();
  await expect(target).toHaveAttribute("data-mounts", "1");
  await expect(still).toBeVisible();
  await expect(state).toBeVisible();
  await expect(target.locator(".ic-run")).toBeHidden();
  await target.locator(".demo-body").dispatchEvent("draw");
  await expect(still).toBeHidden();
  await expect(state).toHaveCount(0);
  await expect(target.locator(".ic-run")).toBeVisible();
  expect(await geometry(target)).toEqual(before);
});

test("018 R6, R9 expanded Tab skips hidden controls until the first draw", async ({
  page,
}) => {
  await open(page, ["instacad"], "instacad");
  await go(page, "instacad");
  const target = win(page, "instacad");
  const restore = target.locator(".expand");
  const link = target.locator(".meta a");
  const run = target.locator(".ic-run");
  await expect(target).toHaveAttribute("data-mounts", "1");
  await restore.click();
  await expect(target).toHaveAttribute("role", "dialog");
  await expect(restore).toBeFocused();
  await expect(run).toHaveCSS("visibility", "hidden");
  for (const stop of [link, restore, link]) {
    await page.keyboard.press("Tab");
    await expect(stop).toBeFocused();
  }
  await target.locator(".demo-body").dispatchEvent("draw");
  await expect(run).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(run).toBeFocused();
});

// Follows tests/e2e/host-load.spec.ts R12 (JS and stylesheet failures).
for (const ext of ["js", "css"]) {
  test(`018 R3.c Retry after a failed ${ext} fetches both fresh URLs and mounts once`, async ({
    page,
    errors,
  }) => {
    await page.route(`**/fixture/castlewars.${ext}`, (route) =>
      route.fulfill({
        status: 503,
        contentType: ext === "js" ? "text/javascript" : "text/css",
        body: "",
      }),
    );
    const requests = await open(page, ["castlewars"]);
    await go(page, "castlewars");
    const target = win(page, "castlewars");
    const area = target.locator(".demo-area");
    await expect(area.locator("img")).toBeVisible();
    await expect(area.getByRole("status")).toHaveText(
      "Couldn’t load the demo.",
    );
    await expect(target).not.toHaveAttribute("data-mounts");
    const retry = area.getByRole("button", { name: "Retry" });
    await retry.click();
    await expect(target).toHaveAttribute("data-mounts", "1");
    await expect(retry).toHaveCount(0);
    await expect(area.locator("img")).toBeHidden();
    await expect(area.locator(".demo-body")).toHaveCSS("--fixture", "loaded");
    expect(requests.sort()).toEqual([
      "castlewars.css",
      "castlewars.css?retry=1",
      "castlewars.js",
      "castlewars.js?retry=1",
    ]);
    await expect(page.locator('link[href*="/fixture/"]')).toHaveCount(1);
    errors.splice(
      0,
      errors.length,
      ...errors.filter((e) => !/status of 503/.test(e)),
    );
  });
}

async function pan(page: Page, deltaX: number) {
  await page.evaluate(async (dx) => {
    document
      .getElementById("vp")!
      .dispatchEvent(new WheelEvent("wheel", { deltaX: dx }));
    await new Promise(requestAnimationFrame);
  }, deltaX);
}

// Follows tests/e2e/castlewars.spec.ts R4 (leave, return and simulated tab visibility).
test("018 R4.a pause within a frame, retain the tick and resume after a pan or a hidden tab", async ({
  page,
}) => {
  await open(page, ["castlewars"]);
  await go(page, "castlewars");
  const target = win(page, "castlewars");
  await expect.poll(() => ticks(target)).toBeGreaterThan(1);
  const trace = await target.evaluate(async (el) => {
    const { dataset } = el as HTMLElement;
    const tick = () => Number(dataset.ticks);
    const frame = () => new Promise(requestAnimationFrame);
    const pan = (deltaX: number) =>
      document
        .getElementById("vp")!
        .dispatchEvent(new WheelEvent("wheel", { deltaX }));
    function hide(hidden: boolean) {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: hidden,
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: hidden ? "hidden" : "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }
    const start = tick();
    pan(3000);
    await frame();
    if (el.getBoundingClientRect().right > 0)
      throw new Error("Window still in view");
    const out = tick();
    await frame();
    await frame();
    const paused = tick();
    pan(-3000);
    await frame();
    await frame();
    const back = tick();
    hide(true);
    await frame();
    await frame();
    const hidden = tick();
    hide(false);
    await frame();
    return {
      start,
      out,
      paused,
      back,
      hidden,
      end: tick(),
      shows: dataset.shows,
    };
  });
  expect(trace.out - trace.start).toBeLessThanOrEqual(1);
  expect(trace.paused).toBe(trace.out);
  expect(trace.back).toBe(trace.paused + 1);
  expect(trace.hidden).toBe(trace.back);
  expect(trace.end).toBe(trace.hidden + 1);
  expect(trace.shows).toMatch(/10101$/);
  await expect(target).toHaveAttribute("data-mounts", "1");
});

test("018 R4.b a two-second pan reads no layout while Castle Wars ticks and another demo becomes ready", async ({
  page,
}) => {
  await open(page, ["castlewars", "insider"], "insider");
  await go(page, "castlewars");
  const running = win(page, "castlewars");
  await expect.poll(() => ticks(running)).toBeGreaterThan(1);
  await expect(win(page, "insider")).toHaveAttribute("data-mounts", "1");
  await frame(page);
  const reads = await countReads(page);
  const result = await reads.evaluate(async (log) => {
    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const counts = document.querySelector<HTMLElement>(
      '[data-win="castlewars"]',
    )!.dataset;
    const start = Number(counts.ticks);
    const before = new DOMMatrix(world.style.transform).e;
    const first = performance.now();
    log.length = 0;
    let dx = 0;
    do {
      vp.dispatchEvent(new WheelEvent("wheel", { deltaX: 1 }));
      if (++dx === 3)
        document.querySelector("[data-wait]")!.dispatchEvent(new Event("draw"));
      await new Promise(requestAnimationFrame);
    } while (performance.now() - first < 2000);
    return {
      reads: log.slice(),
      ticks: Number(counts.ticks) - start,
      dx,
      moved: before - new DOMMatrix(world.style.transform).e,
    };
  });
  expect(result.reads).toEqual([]);
  expect(result.ticks).toBeGreaterThan(0);
  expect(result.moved).toBeCloseTo(result.dx, 1);
  await expect(win(page, "insider").locator(".demo-body")).toBeVisible();
  await expect(running).toBeInViewport();
});

for (const interrupt of [false, true]) {
  test(`018 R6.a only the expanded demo runs until Restore${interrupt ? " during opening" : ""}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: interrupt ? "no-preference" : "reduce",
    });
    await open(page, ["castlewars", "crawler"]);
    await page.locator("#zFit").click();
    const first = win(page, "castlewars");
    const second = win(page, "crawler");
    for (const target of [first, second])
      await expect.poll(() => ticks(target)).toBeGreaterThan(1);
    const canvas = await first.locator("canvas").elementHandle();
    if (interrupt) {
      test.skip(
        !(await page.evaluate(() => !!document.startViewTransition)),
        "No View Transitions",
      );
      // Pause at ready, as in expand.spec.ts R14.e.
      await page.evaluate(() => {
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = (update) => {
          const t = start(update);
          t.ready.then(() =>
            document.getAnimations().forEach((a) => a.pause()),
          );
          return t;
        };
      });
    }
    const button = first.locator(".expand");
    await button.click();
    await expect(first).toHaveAttribute("role", "dialog");
    await expect(second).toHaveAttribute("data-shows", /10$/);
    const paused = await ticks(second);
    const current = await ticks(first);
    await expect.poll(() => ticks(first)).toBeGreaterThan(current);
    expect(await ticks(second)).toBe(paused);
    expect(await canvas!.evaluate((el) => el.isConnected)).toBe(true);
    if (interrupt) await expect(first).toHaveClass(/\bresizing\b/);
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("role", "region");
    await expect(first).not.toHaveClass(/\bresizing\b/);
    await expect(second).toHaveAttribute("data-shows", /101$/);
    await expect.poll(() => ticks(second)).toBeGreaterThan(paused);
    await expect(first).toHaveAttribute("data-shows", /1$/);
    for (const target of [first, second])
      await expect(target).toHaveAttribute("data-mounts", "1");
    expect(
      await canvas!.evaluate(
        (el) => el === document.querySelector('[data-win="castlewars"] canvas'),
      ),
    ).toBe(true);
  });
}

// Follows tests/e2e/castlewars.spec.ts R8.a, with the JS response delayed.
test("018 R9.a Tab keeps focus in the loading window and reaches the first ready control after the link", async ({
  page,
  browserName,
}) => {
  const release = await holdChunk(page);
  const requests = await open(page, ["instacad"]);
  const target = win(page, "instacad");
  const previous = win(page, "pentimento");
  await previous.focus();
  await previous.locator(".demo-ready .tb button").focus();
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
  await expect.poll(() => requests).toContain("instacad.js");
  await expect(target.locator(".demo-state")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(target.locator(".home")).toBeFocused();
  await page.keyboard.press("Tab");
  const last =
    browserName === "webkit"
      ? target.locator(".expand")
      : target.locator(".meta a");
  if (browserName !== "webkit") await page.keyboard.press("Tab");
  await expect(last).toBeFocused();
  release();
  const run = target.getByRole("button", { name: "Run the agent" });
  await expect(run).toBeVisible();
  await expect(last).toBeFocused();
  await pan(page, 3000);
  await expect(run).not.toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(run).toBeFocused();
  await expect(run).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press("Enter");
  await expect(target).toHaveAttribute("data-presses", "1");
  await expect(run).toBeFocused();
});

// As in minimap.spec.ts R17, the window center misses the map but the button crosses it.
test("018 R9 Alt + Down uses the ready control's cached box to avoid the minimap", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 desktop");
  await open(page, ["instacad"]);
  await go(page, "instacad");
  const run = win(page, "instacad").locator(".ic-run");
  await expect(run).toBeVisible();
  await run.focus();
  await frame(page);
  const setup = await run.evaluate(async (el) => {
    const vp = document.getElementById("vp")!;
    vp.dispatchEvent(
      new WheelEvent("wheel", { ctrlKey: true, deltaY: 100 * Math.log(4) }),
    );
    await new Promise(requestAnimationFrame);
    const button = el.getBoundingClientRect();
    const map = document.querySelector(".mapbox")!.getBoundingClientRect();
    vp.dispatchEvent(
      new WheelEvent("wheel", {
        deltaX: button.left - map.left - 8,
        deltaY: button.bottom - map.top + 3,
      }),
    );
    await new Promise(requestAnimationFrame);
    const box = el.closest(".sheet-win")!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const left =
      document.getElementById("card")!.getBoundingClientRect().right + 24;
    const step =
      24 * new DOMMatrix(document.getElementById("world")!.style.transform).a;
    return {
      fits:
        box.left >= left &&
        box.right <= innerWidth &&
        box.top >= 24 &&
        box.bottom + step <= innerHeight,
      centerClear: box.top + box.height / 2 + step < map.top,
      crosses:
        r.left < map.right &&
        r.right > map.left &&
        r.bottom <= map.top &&
        r.bottom + step > map.top &&
        r.top + step < map.bottom,
    };
  });
  expect(setup).toEqual({ fits: true, centerClear: true, crosses: true });
  await page.keyboard.press("Alt+ArrowDown");
  await frame(page);
  await expect(win(page, "instacad")).toHaveCSS("translate", "2400px 104px");
  await expect(run).toBeFocused();
  expect(
    await run.evaluate((el) => {
      const button = el.getBoundingClientRect();
      const map = document.querySelector(".mapbox")!.getBoundingClientRect();
      return button.right <= map.left || button.bottom <= map.top;
    }),
  ).toBe(true);
});
