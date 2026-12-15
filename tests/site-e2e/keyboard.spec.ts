import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

function luminance(rgb: string) {
  const [r, g, b] = rgb.match(/\d+/g)!.map((channel) => {
    const v = Number(channel) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function openSheet(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`R17.a, R17.c Tab order, free view and focus contrast in ${colorScheme}`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openSheet(page);
    // 018 R9: bring all registered controls near before recording their order.
    await page.evaluate(() => document.getElementById("zFit")!.click());
    for (const demo of await page
      .locator(".demo-area:has(template[data-js])")
      .all())
      await expect(demo).toHaveClass(/\bdemo-ready\b/);
    const controls = page.locator(
      "#card :is(button,a):visible, [data-win], [data-win] :is(button,a,[tabindex='0']):visible, .zoom button",
    );
    const order = await controls.evaluateAll((els) =>
      els
        .filter((el) => el.matches("[data-win]"))
        .map((el) => el.getAttribute("data-win")),
    );
    expect(order).toEqual([
      "castlesiege",
      "castlewars",
      "pentimento",
      "instacad",
      "crawler",
      "insider",
      "paint",
      "music",
      "notes",
    ]);
    // WebKit, like Safari by default, skips links on Tab (Option + Tab reaches them).
    const expected =
      browserName === "webkit"
        ? await controls.and(page.locator(":not(a)")).all()
        : await controls.all();
    await page.evaluate(() => {
      const vp = document.getElementById("vp")!;
      vp.dispatchEvent(
        new WheelEvent("wheel", { ctrlKey: true, deltaY: -1000 }),
      );
      vp.dispatchEvent(
        new WheelEvent("wheel", { deltaX: 20000, deltaY: 20000 }),
      );
    });
    for (const control of expected) {
      await page.keyboard.press("Tab");
      const ring = await control.evaluate(async (el) => {
        await new Promise(requestAnimationFrame);
        const name =
          el.getAttribute("aria-label") ??
          el.getAttribute("data-win") ??
          el.textContent;
        if (el !== document.activeElement || !el.matches(":focus-visible"))
          throw new Error(
            `Expected visible focus on ${name}, got ${document.activeElement?.tagName}`,
          );
        const box = el.getBoundingClientRect();
        const panel = document.getElementById("card")!.getBoundingClientRect();
        const phone = innerWidth <= 760;
        if (el.closest("[data-win]")) {
          const left = phone ? 0 : panel.right + 24;
          const top = phone ? panel.bottom : 24;
          if (
            box.left < left - 1 ||
            box.top < top - 1 ||
            box.right > innerWidth + 1 ||
            box.bottom > innerHeight + 1
          )
            throw new Error(
              `${name} outside free view: ${JSON.stringify(box)}`,
            );
        }
        const center = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
        if (!el.contains(center)) throw new Error(`Covered focus on ${name}`);
        const css = getComputedStyle(el);
        const width = parseFloat(css.outlineWidth);
        const offset = parseFloat(css.outlineOffset);
        if (!width || css.outlineStyle === "none")
          throw new Error(`No ring on ${name}`);
        // 018 R1: these outlines sit directly on the window fill.
        if (
          offset === 0 &&
          el.matches(".cw button, .pent-demo :is(button, .cmd), .ic-run")
        )
          return {
            name,
            color: css.outlineColor,
            adjacent: getComputedStyle(el.closest("[data-win]")!)
              .backgroundColor,
          };
        // R17.c: inset rings sit on the button fill. Outer rings have a solid band on both sides.
        if (offset < 0) {
          if (-offset <= width + parseFloat(css.borderRightWidth))
            throw new Error(`Ring touches border on ${name}`);
          let bg = el;
          while (getComputedStyle(bg).backgroundColor === "rgba(0, 0, 0, 0)")
            bg = bg.parentElement!;
          return {
            name,
            color: css.outlineColor,
            adjacent: getComputedStyle(bg).backgroundColor,
          };
        }
        const band = css.boxShadow.match(
          /(rgb\([^)]+\)) 0px 0px 0px ([\d.]+)px/,
        );
        if (!band || offset < 1 || Number(band[2]) <= offset + width)
          throw new Error(`No contrasting band on ${name}: ${css.boxShadow}`);
        return { name, color: css.outlineColor, adjacent: band[1] };
      });
      const a = luminance(ring.color),
        b = luminance(ring.adjacent);
      expect(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        JSON.stringify(ring),
      ).toBeGreaterThanOrEqual(3);
    }
    await expect(page.locator("#zFit")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#zIn")).toBeFocused();
  });
}

test("R9.e Alt + arrows move 24 sheet px and Home restores the position without a pan", async ({
  page,
}) => {
  await openSheet(page);
  const win = page.locator('[data-win="castlesiege"]');
  await win.focus();
  const position = () =>
    win.evaluate(async (el) => {
      await new Promise(requestAnimationFrame);
      const transform = document.getElementById("world")!.style.transform;
      const m = new DOMMatrix(transform);
      const box = el.getBoundingClientRect();
      return { x: (box.x - m.e) / m.a, y: (box.y - m.f) / m.a, transform };
    });
  const start = await position();
  for (const [key, dx, dy] of [
    ["Alt+ArrowRight", 24, 0],
    ["Alt+ArrowDown", 24, 24],
    ["Alt+ArrowLeft", 0, 24],
    ["Alt+ArrowUp", 0, 0],
    ["Tab", 0, 0],
    ["Alt+ArrowLeft", -24, 0],
    ["Home", 0, 0],
  ] as const) {
    await page.keyboard.press(key);
    const pos = await position();
    expect(pos.transform, key).toBe(start.transform);
    expect(pos.x, key).toBeCloseTo(start.x + dx, 1);
    expect(pos.y, key).toBeCloseTo(start.y + dy, 1);
  }
  await expect(win.locator(".home")).toBeFocused();
});
