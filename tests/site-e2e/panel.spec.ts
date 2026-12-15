import type { Page } from "@playwright/test";
import { appEntries } from "../../site/app-entries";
import { expect, test } from "../e2e/helpers";

const frame = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  await frame(page);
});

async function away(page: Page) {
  await page.evaluate(() => {
    const vp = document.getElementById("vp")!;
    vp.dispatchEvent(new WheelEvent("wheel", { ctrlKey: true, deltaY: -1000 }));
    vp.dispatchEvent(
      new WheelEvent("wheel", { deltaX: 20000, deltaY: -20000 }),
    );
  });
  await frame(page);
}

test("R11.a every project and Quick tool fits in the free view after a press", async ({
  page,
  isMobile,
}) => {
  const controls = await page.locator("#card [data-go]").all();
  expect(controls).toHaveLength(9);
  for (const button of controls) {
    await away(page);
    if (isMobile) {
      await page.locator(".railtoggle").tap();
      await button.tap();
      await expect(page.locator(".railtoggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    } else await button.click();
    await frame(page);
    const id = await button.getAttribute("data-go");
    const win = page.locator(`[data-win="${id}"]`);
    if (
      appEntries.includes(id!) &&
      (await button.evaluate((el) => el.classList.contains("app")))
    )
      await expect(win.locator("iframe")).toBeFocused();
    else await expect(win).toBeFocused();
    const inside = await win.evaluate((el) => {
      const panel = document.getElementById("card")!.getBoundingClientRect();
      const map = document.querySelector(".mapbox")!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const phone = innerWidth <= 760;
      return (
        b.left >= (phone ? 0 : panel.right + 24) - 1 &&
        b.top >= (phone ? panel.bottom : 24) - 1 &&
        b.right <= innerWidth + 1 &&
        b.bottom <= innerHeight + 1 &&
        (b.right <= map.left || b.bottom <= map.top)
      );
    });
    expect(inside, id!).toBe(true);
  }
});

test("R11.b panning changes the one current project, including near a tool", async ({
  page,
}) => {
  const current = page.locator("#card [aria-current]");
  for (const [id, expected] of [
    ["castlesiege", "castlesiege"],
    ["castlewars", "castlewars"],
    ["crawler", "crawler"],
    ["music", "instacad"],
  ]) {
    await page.locator(`[data-win="${id}"]`).evaluate((el) => {
      const box = el.getBoundingClientRect();
      document.getElementById("vp")!.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: box.left + box.width / 2 - innerWidth / 2,
          deltaY: box.top + box.height / 2 - innerHeight / 2,
        }),
      );
    });
    await frame(page);
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("aria-current", "location");
    await expect(current).toHaveAttribute("data-go", expected);
  }
});

test("R11.c, R15.a Reset returns all windows and the camera in one frame", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = (reset = false) =>
    page.evaluate(async (reset) => {
      if (reset) document.getElementById("reset")!.click();
      await new Promise(requestAnimationFrame);
      return {
        camera: document.getElementById("world")!.style.transform,
        positions: [...document.querySelectorAll("[data-win]")].map(
          (el) => getComputedStyle(el).translate,
        ),
      };
    }, reset);
  const start = await state();
  for (const win of await page.locator("[data-win]").all()) {
    await win.focus();
    await page.keyboard.press("Alt+ArrowRight");
  }
  await away(page);
  const moved = await state();
  expect(moved.camera).not.toBe(start.camera);
  expect(
    moved.positions.filter((p, i) => p !== start.positions[i]),
  ).toHaveLength(9);
  if (isMobile) await page.locator(".railtoggle").tap();
  expect(await state(true)).toEqual(start);
  expect(await state()).toEqual(start);
  if (isMobile) await expect(page.locator(".railtoggle")).toBeFocused();
});

test("R10.b, R11.a, R15.a a moved project updates the map and navigation target", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const win = page.locator('[data-win="instacad"]');
  await win.focus();
  await frame(page);
  const mark = page.locator('[data-mark="instacad"]');
  const before = await mark.boundingBox();
  const camera = () =>
    page.locator("#world").evaluate((el) => el.style.transform);
  const start = await camera();
  for (let i = 0; i < 32; i++) await page.keyboard.press("Alt+ArrowRight");
  await frame(page);
  expect(await camera()).not.toBe(start);
  await expect(win).toBeFocused();
  await expect(win).toBeInViewport({ ratio: 1 });
  expect(await mark.boundingBox()).not.toEqual(before);
  await away(page);
  if (isMobile) await page.locator(".railtoggle").tap();
  const result = await win.evaluate(async (el) => {
    document.querySelector<HTMLButtonElement>('[data-go="instacad"]')!.click();
    await new Promise(requestAnimationFrame);
    const box = el.getBoundingClientRect();
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return {
      x: (box.left - m.e) / m.a,
      inside:
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= innerWidth &&
        box.bottom <= innerHeight,
    };
  });
  expect(result.x).toBeCloseTo(2400 + 32 * 24, 1);
  expect(result.inside).toBe(true);
  await expect(page.locator("nav [aria-current]")).toHaveAttribute(
    "data-go",
    "instacad",
  );
});

test("R11.d the phone bar opens and closes and Resume is a plain link", async ({
  page,
  isMobile,
}) => {
  const toggle = page.locator(".railtoggle");
  const more = page.locator("#more");
  if (isMobile) {
    await expect(toggle).toHaveText("about ▾");
    await expect(toggle).toHaveAttribute("aria-controls", "more");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(more).toBeHidden();
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveText("close ▴");
  } else await expect(toggle).toBeHidden();
  await expect(page.getByRole("link", { name: /Resume/ })).toHaveAttribute(
    "href",
    "/resume",
  );
  if (!isMobile) return;
  await expect(more).toBeVisible();
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(more).toBeHidden();
  await toggle.tap();
  await page.locator("#reset").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-win="castlesiege"]')).toBeFocused();
  await expect(more).toBeHidden();
  await toggle.tap();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});
