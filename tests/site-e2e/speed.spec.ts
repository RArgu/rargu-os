import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { holdDemoScripts } from "./demo-steps";

test.use({ headless: true });

test("017 Go/no-go 3: cold phone load and project press on Fast 4G", async ({
  page,
  baseURL,
}) => {
  await measure(page, new URL(baseURL!).origin);
});

test("018 Go/no-go 2: project press while the demo chunks are loading", async ({
  page,
  baseURL,
}) => {
  const { pending, release } = await holdDemoScripts(page);
  try {
    await measure(page, new URL(baseURL!).origin, pending);
  } finally {
    release();
  }
  await expect(
    page.locator('[data-win="instacad"] .demo-ready'),
  ).toBeAttached();
});

async function measure(page: Page, origin: string, pending?: Set<string>) {
  await page.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  );
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  // DevTools Fast4GConditions, including its latency and throughput adjustments.
  // https://chromium.googlesource.com/devtools/devtools-frontend/+/main/front_end/core/sdk/NetworkManager.ts
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 60 * 2.75,
    downloadThroughput: (9_000_000 / 8) * 0.9,
    uploadThroughput: (1_500_000 / 8) * 0.9,
    connectionType: "cellular4g",
  });

  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  const project = page.locator('nav [data-go="instacad"]');
  const metrics = await project.evaluateHandle((button) => {
    const result = { lcp: 0, cls: 0, press: -1, first: false };
    if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift"))
      throw new Error("No layout-shift entries");
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) result.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const shift = e as PerformanceEntry & {
          hadRecentInput: boolean;
          value: number;
        };
        // Go/no-go 3: any unexpected shift fails, in any CLS session.
        if (!shift.hadRecentInput) result.cls += shift.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
    const input = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!button.contains((e as PerformanceEventTiming).target)) continue;
        if (e.entryType === "first-input") result.first = true;
        result.press = Math.max(result.press, e.duration);
      }
    });
    const events = { type: "event", buffered: true, durationThreshold: 16 };
    input.observe(events);
    input.observe({ type: "first-input", buffered: true });
    return result;
  });

  await page.evaluate(async () => {
    await document.fonts.ready;
    await document
      .querySelector<HTMLImageElement>('[data-win="castlesiege"] img')!
      .decode();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  if (pending) {
    // All three near JS responses stay pending through the first paint after the tap.
    await expect
      .poll(() => [...pending].sort())
      .toEqual(["castlewars", "crawler", "insider"]);
  } else {
    await expect(page.locator(".demo-ready")).toHaveCount(3);
    await page.waitForLoadState("networkidle");
  }
  await expect.poll(() => metrics.evaluate((m) => m.lcp)).toBeGreaterThan(0);

  // Reserve first-input for the project, including taps below the 16 ms event threshold.
  await page.locator(".railtoggle").evaluate((el: HTMLElement) => el.click());
  await project.tap();
  await expect(page.locator('[data-win="instacad"]')).toBeFocused();
  await expect.poll(() => metrics.evaluate((m) => m.first)).toBe(true);
  // The first-input entry can arrive before the click's paint.
  const { lcp, cls, press } = await metrics.evaluate(async (m) => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return m;
  });
  console.log(
    `Demos ${pending ? "loading" : "ready"}: LCP ${lcp} ms, CLS ${cls}, project press ${press} ms`,
  );
  await expect(page.locator('[data-win="instacad"]')).toBeInViewport({
    ratio: 0.99,
  });
  if (pending) {
    await expect.poll(() => pending.has("instacad")).toBe(true);
    await expect(
      page.locator('[data-win="instacad"] .demo-state'),
    ).toBeVisible();
    await expect(page.locator(".demo-ready")).toHaveCount(0);
  } else {
    expect(lcp, "LCP (ms)").toBeLessThan(1500);
    expect(cls, "CLS").toBe(0);
  }
  expect(press, "Project press to next paint (ms)").toBeLessThan(100);
}
