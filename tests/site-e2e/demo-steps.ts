import type { Locator, Page } from "@playwright/test";
import { expect } from "../e2e/helpers";
import { countReads } from "./layout-reads";

export async function openDemo(page: Page, id: "pentimento" | "crawler") {
  const start = Date.UTC(2026, 11, 14);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.clock.runFor(16); // 018 R3: activation follows load.
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator(`[data-go="${id}"]`).click();
  const win = page.locator(`[data-win="${id}"]`);
  await expect(win).toBeFocused();
  await page.clock.runFor(16);
  await expect(win).toBeInViewport();
  await expect(win.locator(".demo-ready")).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(32); // 018 R9: cache controls on a stationary frame.
  return win;
}

export async function hideDemo(
  win: Locator,
  reason: "pan" | "tab",
  hidden: boolean,
) {
  const page = win.page();
  if (reason === "tab") {
    await page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: hidden,
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: hidden ? "hidden" : "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    return;
  }
  await page.evaluate(
    (deltaX) => {
      document
        .getElementById("vp")!
        .dispatchEvent(new WheelEvent("wheel", { deltaX }));
    },
    hidden ? 3000 : -3000,
  );
  await page.clock.runFor(16);
  if (hidden) await expect(win).not.toBeInViewport();
  else await expect(win).toBeInViewport();
}

// 018 R4.b, 017 R7.a: one wheel move per virtual frame, no locator calls during the pan.
export async function panWhileRunning(win: Locator) {
  const page = win.page();
  await expect(win).toBeInViewport();
  const reads = await countReads(page);
  const before = await page.evaluate(() => {
    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const x = new DOMMatrix(world.style.transform).e;
    const start = performance.now();
    function move() {
      if (performance.now() - start >= 2000) return;
      vp.dispatchEvent(new WheelEvent("wheel", { deltaX: 1 }));
      requestAnimationFrame(move);
    }
    move();
    return x;
  });
  await page.clock.runFor(2000);
  expect(await reads.jsonValue()).toEqual([]);
  const after = await page.evaluate(
    () => new DOMMatrix(document.getElementById("world")!.style.transform).e,
  );
  expect(before - after).toBeCloseTo(125, 1);
  await expect(win).toBeInViewport();
}

export async function toggleDemo(win: Locator, role: "dialog" | "region") {
  const event = await win.evaluateHandle((el) => ({
    toggled: new Promise<void>((resolve) =>
      el.addEventListener("toggle", () => resolve(), { once: true }),
    ),
  }));
  await win.locator(".expand").click();
  await expect(win).toHaveAttribute("role", role);
  await event.evaluate((e) => e.toggled);
  await expect(win).not.toHaveClass(/\bresizing\b/);
  if (role === "dialog")
    await expect(win.locator(".wfoot")).toBeInViewport({ ratio: 0.99 });
}
