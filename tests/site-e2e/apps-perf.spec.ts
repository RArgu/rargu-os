import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import {
  apps,
  chooseKey,
  keyMenu,
  ready,
  sheet,
  startButton,
  watchWorker,
  win,
} from "./app-steps";
import { fast4G } from "./fast-4g";
import { countReads } from "./layout-reads";

test.use({ headless: true });
test.beforeEach(async ({ browserName, isMobile, viewport, page }) => {
  expect(browserName).toBe("chromium");
  expect(isMobile).toBe(true);
  expect(viewport).toEqual({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
  ).toBe(true);
});

// speed.spec.ts 017 Go/no-go 3. Use the sheet's clock for both ends, outside the Playwright round trip.
for (const id of apps) {
  test(
    "019 Go/no-go 2 " + id + " tap to ready on Fast 4G at 4× CPU",
    async ({ page }) => {
      test.setTimeout(90_000);
      await fast4G(page);
      const samples: number[] = [];
      for (let i = 0; i < 5; i++) {
        // A fresh document and disabled HTTP cache for every sample.
        await sheet(page);
        await expect(page.locator(".demo-ready")).toHaveCount(3);
        const region = win(page, id);
        const start = await startButton(region);
        await expect(region.locator("iframe")).toHaveCount(0);
        const clock = await start.evaluateHandle((el) => {
          const result = { down: -1, ms: -1 };
          el.addEventListener(
            "pointerdown",
            (event) => {
              if (event.isTrusted) result.down = event.timeStamp;
            },
            { capture: true, once: true },
          );
          const area = el.closest("[data-app]")!;
          window.addEventListener("message", (e) => {
            if (
              e.origin === location.origin &&
              e.source === area.querySelector("iframe")?.contentWindow &&
              e.data?.type === "ready" &&
              result.down >= 0 &&
              result.ms < 0
            )
              result.ms = performance.now() - result.down;
          });
          return result;
        });
        await start.tap();
        await expect(region.locator(".demo-ready")).toBeAttached({
          timeout: 15_000,
        });
        await ready(region);
        const { ms } = await clock.jsonValue();
        expect(ms).toBeGreaterThan(0);
        samples.push(ms);
      }
      const median = [...samples].sort((a, b) => a - b)[2];
      console.log(
        "019 " + id + " Start to ready (ms)",
        samples,
        "median",
        median,
      );
      expect(median).toBeLessThanOrEqual(1500);
    },
  );
}

// demos-perf.spec.ts 018 Go/no-go 3. Both documents share a thread but have different time origins.
async function pan(page: Page) {
  const reads = await countReads(page);
  return reads.evaluate(async (log) => {
    const app = document.querySelector<HTMLIFrameElement>(
      '[data-win="castlesiege"] iframe',
    )!.contentWindow as Window & typeof globalThis;
    const doc = app.document;
    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const x = () => new DOMMatrix(world.style.transform).e;
    const frame = () => new Promise(requestAnimationFrame);
    const tasks: { source: string; at: number; ms: number }[] = [];
    function monitor(w: Window & typeof globalThis, source: string) {
      if (!w.PerformanceObserver.supportedEntryTypes.includes("longtask"))
        throw new Error("Long Tasks API unavailable");
      const offset = w.performance.timeOrigin - performance.timeOrigin;
      const record = (entries: PerformanceEntry[]) => {
        for (const e of entries)
          tasks.push({ source, at: e.startTime + offset, ms: e.duration });
      };
      const observer = new w.PerformanceObserver((list) =>
        record(list.getEntries()),
      );
      observer.observe({ type: "longtask", buffered: true });
      return () => {
        record(observer.takeRecords());
        observer.disconnect();
      };
    }
    const sheetDone = monitor(window, "sheet");
    const appDone = monitor(app, "CastleSiege");
    const target = doc.querySelector<HTMLButtonElement>(
      '[data-cell="4,3"].t-move',
    )!;
    if (app.turns.length) throw new Error("Bot started before the pan");
    await frame();
    const origin = x();
    log.length = 0;
    const start = performance.now();
    let distance = 0,
      sent = -1,
      replied = -1,
      drawn = -1;
    // Move right at 90 px/s so the board on the left stays in the phone view.
    while (distance < 180) {
      const next = Math.min(180, (performance.now() - start) * 0.09);
      vp.dispatchEvent(new WheelEvent("wheel", { deltaX: distance - next }));
      distance = next;
      await frame();
      if (sent < 0 && x() > origin) {
        target.click();
        sent = performance.now() - start;
      }
      const move = app.turns[0]?.result;
      if (!move || "error" in move || drawn >= 0) continue;
      if (replied < 0) replied = performance.now() - start;
      if (doc.querySelectorAll(".cs-moves li").length !== 2) continue;
      // castlesiege.spec.ts landed(): compare the actual sprite with the Worker's destination after the slide.
      const piece = doc.querySelector<HTMLElement>(
        '[data-piece="' + move.piece + '"]',
      )!;
      const cell = doc.querySelector(
        '.last[data-cell="' + move.to.x + "," + move.to.y + '"]',
      );
      if (!cell || piece.getAnimations().length) continue;
      const a = piece.getBoundingClientRect(),
        b = cell.getBoundingClientRect();
      if (
        a.width > 0 &&
        Math.hypot(a.left - b.left, a.top - b.top) < 1 &&
        piece.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        }) &&
        app.getComputedStyle(piece).backgroundImage !== "none" &&
        doc.documentElement.dataset.seen === "true"
      )
        drawn = performance.now() - start;
    }
    const end = performance.now();
    const sample = {
      ms: end - start,
      distance: x() - origin,
      level: app.turns[0]?.search.level.id,
      reply: app.turns[0]?.result,
      sent,
      replied,
      drawn,
      reads: log.slice(),
    };
    // Include the last frame's task and any task that straddles the start.
    await frame();
    await frame();
    sheetDone();
    appDone();
    return {
      ...sample,
      longTasks: tasks.filter(
        (e) => e.ms > 50 && e.at < end && e.at + e.ms > start,
      ),
    };
  });
}

// castlesiege-sheet.spec.ts R5.a and R6.a. Neither the search nor the reply is held.
test("019 Go/no-go 3 a Hard search and its visible reply during a 2 s phone pan at 4× CPU", async ({
  page,
}) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await watchWorker(page, false);
  await sheet(page);
  const region = win(page, "castlesiege");
  await (await startButton(region)).tap();
  const app = await ready(region);
  await keyMenu(app, "Options", "Bot level");
  await chooseKey(app.getByRole("menu").last(), "Hard");
  await expect(app.locator(".cs-statusbar")).toContainText("Hard");
  await app.locator('[data-cell="4,2"]').press("Enter");
  await expect(app.locator('[data-cell="4,3"]')).toHaveClass(/\bt-move\b/);
  await expect(region).toBeInViewport();
  const result = await pan(page);
  console.log("019 phone pan", result);
  await expect(region).toBeInViewport();
  expect(result.distance).toBeCloseTo(180, 1);
  expect(result.ms).toBeGreaterThanOrEqual(2000);
  expect(result.level).toBe("hard");
  expect(result.sent).toBeGreaterThanOrEqual(0);
  expect(result.replied, "No Hard reply during the pan").toBeGreaterThan(
    result.sent,
  );
  expect(
    result.drawn,
    "Reply did not land on the board during the pan",
  ).toBeGreaterThanOrEqual(result.replied);
  expect(result.drawn).toBeLessThan(2000);
  expect(result.reads).toEqual([]);
  expect(result.longTasks).toEqual([]);
});
