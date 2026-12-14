import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const frame = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));
const near = (a: number, b: number) =>
  expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(1);

async function camera(page: Page) {
  await frame(page);
  return page.evaluate(() => {
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return { x: m.e, y: m.f, z: m.a };
  });
}

function wheel(
  page: Page,
  init: Omit<WheelEventInit, "view" | "relatedTarget">,
) {
  return page.evaluate((options) => {
    document
      .getElementById("vp")!
      .dispatchEvent(new WheelEvent("wheel", options));
  }, init);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  await frame(page);
});

test("R10.a zoom and map stay inside the visible view, clear of the panel", async ({
  page,
  isMobile,
}) => {
  async function visible() {
    await frame(page);
    await frame(page);
    await expect(page.locator("#mini")).toBeVisible();
    const result = await page.evaluate(() => {
      const v = visualViewport!;
      const box = document.querySelector(".mapbox")!;
      const r = box.getBoundingClientRect();
      const panel = document.getElementById("card")!.getBoundingClientRect();
      const zoom = box.querySelector(".zoom")!.getBoundingClientRect();
      const mini = box.querySelector("#mini")!.getBoundingClientRect();
      return {
        right: v.offsetLeft + v.width - r.right,
        bottom: v.offsetTop + v.height - r.bottom,
        inside:
          r.left >= v.offsetLeft &&
          r.top >= v.offsetTop &&
          mini.top >= zoom.bottom &&
          mini.bottom <= r.bottom,
        clear: panel.right < r.left || panel.bottom < r.top,
        exposed: [r.left + 2, r.right - 2].every((x) =>
          [r.top + 2, r.bottom - 2].every((y) =>
            box.contains(document.elementFromPoint(x, y)),
          ),
        ),
      };
    });
    expect(result).toMatchObject({ inside: true, clear: true, exposed: true });
    near(result.right, 16);
    near(result.bottom, 16);
  }
  await visible();
  if (isMobile) {
    const toggle = page.locator(".railtoggle");
    for (const expanded of [true, false]) {
      await toggle.tap();
      await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
      await visible();
    }
    // Browser bars can resize only the visual viewport.
    await page.evaluate(() => {
      const v = visualViewport!;
      Object.defineProperty(v, "height", {
        value: v.height - 96,
        configurable: true,
      });
      v.dispatchEvent(new Event("resize"));
    });
    await toggle.tap();
    await visible();
    await toggle.tap();
    await visible();
    await page.evaluate(() => {
      Reflect.deleteProperty(visualViewport!, "height");
      visualViewport!.dispatchEvent(new Event("resize"));
    });
    await visible();
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await visible();
});

// T4's distant Fit case, with the press clear of the desktop panel too.
async function dragFar(page: Page) {
  const x = page.viewportSize()!.width <= 760 ? 120 : 300;
  const start = await camera(page);
  await wheel(page, { ctrlKey: true, deltaY: 100 * Math.log(start.z) });
  const zoom = await camera(page);
  await wheel(page, { deltaX: zoom.x + 2480 - x, deltaY: zoom.y - 80 });
  await frame(page);
  await page.mouse.move(x, 180);
  await page.mouse.down();
  await page.mouse.move(x + 100, 180);
  await wheel(page, { deltaX: 4900 });
  const dragged = await camera(page);
  await page.mouse.up();
  await frame(page);
  const insta = (await page.locator('[data-win="instacad"]').boundingBox())!;
  near((insta.x - dragged.x) / dragged.z, 7400);
}

for (const key of ["Home", "Enter", "Space"]) {
  test(`R9.e, R17 ${key} on Home keeps focus in view after a 5,000 px drag`, async ({
    page,
  }) => {
    await dragFar(page);
    const win = page.locator('[data-win="instacad"]');
    const home = win.locator(".home");
    await home.focus();
    await frame(page);
    // The camera fit can leave a window edge a fraction of a pixel past the view.
    await expect(home).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press(key);
    await frame(page);
    await expect(home).toBeFocused();
    await expect(home).toBeInViewport({ ratio: 0.99 });
    await expect(win).toBeInViewport({ ratio: 0.99 });
    await expect(win).toHaveCSS("translate", "2400px 80px");
  });
}

test("R17 Alt + Down keeps the focused Home button clear of the minimap", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 desktop");
  const win = page.locator('[data-win="castlesiege"]');
  const home = win.locator(".home");
  await wheel(page, { ctrlKey: true, deltaY: 100 * Math.log(5) });
  await frame(page);
  const box = (await win.boundingBox())!;
  await wheel(page, { deltaX: box.x - 1100, deltaY: box.y - 510 });
  await home.focus();
  const start = await camera(page);
  expect(start.z).toBeCloseTo(0.2, 5);
  near((await win.boundingBox())!.y, 510);
  // R2-2: the bottom of the window crosses the map before the button does.
  for (let i = 0; i < 25; i++) await page.keyboard.press("Alt+ArrowDown");
  expect(await camera(page)).toEqual(start);
  near((await win.boundingBox())!.y, 630);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Alt+ArrowDown");
  await frame(page);
  await expect(home).toBeFocused();
  expect(
    await home.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
      );
    }),
  ).toBe(true);
});

async function readMap(page: Page) {
  await frame(page);
  return page.locator("#mini").evaluate((mini) => {
    const rect = (el: Element) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    };
    const views = mini.querySelectorAll(":scope > :not([data-mark])");
    const marks = [...mini.querySelectorAll<HTMLElement>("[data-mark]")].map(
      (el) => ({ ...rect(el), id: el.dataset.mark! }),
    );
    return {
      map: rect(mini),
      marks,
      count: views.length,
      view: rect(views[0]),
    };
  });
}

// R10: use the camera-transformed windows and viewport, before the border snaps.
async function checkView(page: Page) {
  const { map, view, marks, count } = await readMap(page);
  expect(count).toBe(1);
  const { width, height } = page.viewportSize()!;
  const windows = await page.locator("[data-win]").evaluateAll((els) =>
    els.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { id: el.getAttribute("data-win"), x, y, width, height };
    }),
  );
  const left = Math.min(0, ...windows.map((w) => w.x));
  const top = Math.min(0, ...windows.map((w) => w.y));
  const right = Math.max(width, ...windows.map((w) => w.x + w.width));
  const bottom = Math.max(height, ...windows.map((w) => w.y + w.height));
  const scale = Math.min(
    (map.width - 12) / (right - left),
    (map.height - 12) / (bottom - top),
  );
  const x = map.x + (map.width - (left + right) * scale) / 2;
  const y = map.y + (map.height - (top + bottom) * scale) / 2;
  near(view.x, x);
  near(view.y, y);
  near(view.width, width * scale);
  near(view.height, height * scale);
  near(view.x + view.width, x + width * scale);
  near(view.y + view.height, y + height * scale);
  return { map, view, marks, windows, x, y, scale };
}

test.describe("R10.b at fractional device scale", () => {
  test.use({ deviceScaleFactor: 1.25 });

  test("one closed view box follows the camera through pan and zoom", async ({
    page,
  }) => {
    async function checkBorder() {
      const { view } = await checkView(page);
      const { widths, style, dpr } = await page
        .locator("#mini > :not([data-mark])")
        .evaluate((el) => {
          const css = getComputedStyle(el);
          return {
            widths: [
              css.borderTopWidth,
              css.borderRightWidth,
              css.borderBottomWidth,
              css.borderLeftWidth,
            ],
            style: css.borderStyle,
            dpr: devicePixelRatio,
          };
        });
      expect(style).toBe("solid");
      expect(new Set(widths).size).toBe(1);
      expect(Math.abs(parseFloat(widths[0]) - 2) * dpr).toBeLessThan(1);
      for (const edge of [
        view.x,
        view.y,
        view.x + view.width,
        view.y + view.height,
      ])
        expect(edge * dpr).toBeCloseTo(Math.round(edge * dpr), 1);
      return view;
    }
    const start = await checkBorder();
    await wheel(page, { deltaX: 420, deltaY: 210 });
    const pan = await checkBorder();
    expect(pan.x).not.toBe(start.x);
    await wheel(page, { ctrlKey: true, deltaY: -40 });
    expect((await checkBorder()).width).toBeLessThan(pan.width);
  });
});

test("R10.b all nine marks and the view box track a real 5,000 px drag", async ({
  page,
}) => {
  await dragFar(page);
  const { map, view, marks, windows, x, y, scale } = await checkView(page);
  expect(marks).toHaveLength(9);
  for (const box of [...marks, view]) {
    expect(box.x).toBeGreaterThan(map.x);
    expect(box.y).toBeGreaterThan(map.y);
    expect(box.x + box.width).toBeLessThan(map.x + map.width);
    expect(box.y + box.height).toBeLessThan(map.y + map.height);
  }
  for (const win of windows) {
    const mark = marks.find((m) => m.id === win.id)!;
    near(mark.x, x + win.x * scale);
    near(mark.y, y + win.y * scale);
    near(mark.width, win.width * scale);
    near(mark.height, win.height * scale);
    expect(Math.min(mark.width, mark.height)).toBeGreaterThanOrEqual(2);
  }
  // At this distance even the largest window would be under 2 px.
  await wheel(page, { deltaX: 100000 });
  for (const mark of (await readMap(page)).marks)
    expect(Math.min(mark.width, mark.height)).toBeGreaterThanOrEqual(2);
});

test("R10.c click centers a point and a drag holds the grab and the scale", async ({
  page,
}) => {
  const { width, height } = page.viewportSize()!;
  const start = await camera(page);
  const { view, x: left, y: top, scale } = await checkView(page);
  const x = Math.round(view.x + view.width * 0.7);
  const y = Math.round(view.y + view.height * 0.6);
  await page.mouse.click(x, y);
  const clicked = await camera(page);
  near(clicked.x, start.x + width / 2 - (x - left) / scale);
  near(clicked.y, start.y + height / 2 - (y - top) / scale);
  const before = await checkView(page);
  const grabX = Math.round(before.view.x + before.view.width * 0.3);
  const grabY = Math.round(before.view.y + before.view.height * 0.4);
  await page.mouse.move(grabX, grabY);
  await page.mouse.down();
  for (const d of [0, 10, 32]) {
    await page.mouse.move(grabX - d, grabY - d);
    const held = await readMap(page);
    expect(held.marks).toEqual(before.marks);
    near(held.view.x, before.view.x - d);
    near(held.view.y, before.view.y - d);
    const c = await camera(page);
    near(c.x, clicked.x + d / before.scale);
    near(c.y, clicked.y + d / before.scale);
  }
  await page.mouse.up();
  const after = await readMap(page);
  expect(after.marks).not.toEqual(before.marks);
  expect(after.view.x).toBeGreaterThan(after.map.x);
  expect(after.view.y).toBeGreaterThan(after.map.y);
});

test("R10.c touch cancel releases the fixed map", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  const session = await page.context().newCDPSession(page);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchCancel",
    ...points: number[][]
  ) => {
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
    await frame(page); // Chrome delivers touch moves at the start of the next frame.
  };
  const { view, marks } = await readMap(page);
  const x = Math.round(view.x + view.width / 2);
  const y = Math.round(view.y + view.height / 2);
  await touch("touchStart", [x, y]);
  for (const d of [10, 20, 30]) await touch("touchMove", [x - d, y]);
  const held = await readMap(page);
  expect(held.marks).toEqual(marks);
  near(held.view.x, view.x - 30);
  await page.waitForTimeout(200); // T5: stop before lifting a fast touch.
  await touch("touchCancel");
  expect((await readMap(page)).marks).not.toEqual(marks);
});

test("R10.d reach home and distant windows by pointer and by map arrows", async ({
  page,
  isMobile,
}) => {
  await dragFar(page);
  const { width, height } = page.viewportSize()!;
  async function reached(id: string) {
    await frame(page);
    const r = (await page.locator(`[data-win="${id}"]`).boundingBox())!;
    expect(Math.abs(r.x + r.width / 2 - width / 2)).toBeLessThan(100);
    expect(Math.abs(r.y + r.height / 2 - height / 2)).toBeLessThan(100);
  }
  for (const id of ["castlesiege", "instacad", "castlesiege"]) {
    const mark = (await page.locator(`[data-mark="${id}"]`).boundingBox())!;
    const x = Math.round(mark.x + mark.width / 2);
    const y = Math.round(mark.y + mark.height / 2);
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await reached(id);
  }
  await page.locator("#zFit").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#mini")).toBeFocused();
  const home = await camera(page);
  for (const key of ["ArrowRight", "ArrowLeft"]) {
    for (let i = 0; i < 58; i++) await page.keyboard.press(key);
    await reached(key === "ArrowRight" ? "instacad" : "castlesiege");
  }
  near((await camera(page)).x, home.x);
  await page.keyboard.press("ArrowDown");
  near((await camera(page)).y, home.y - 120 * home.z);
  await page.keyboard.press("ArrowUp");
  near((await camera(page)).y, home.y);
});
