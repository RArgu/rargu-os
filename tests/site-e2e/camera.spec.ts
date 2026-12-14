import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const frame = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => done())),
  );

async function openSheet(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  await frame(page);
}

async function camera(page: Page) {
  await frame(page);
  return page.evaluate(() => {
    const matrix = new DOMMatrix(
      document.getElementById("world")!.style.transform,
    );
    return { x: matrix.e, y: matrix.f, z: matrix.a };
  });
}

function wheel(
  page: Page,
  init: Omit<WheelEventInit, "view" | "relatedTarget">,
) {
  return page.evaluate((options) => {
    const e = new WheelEvent("wheel", {
      ...options,
      bubbles: true,
      cancelable: true,
    });
    document.getElementById("vp")!.dispatchEvent(e);
    return e.defaultPrevented;
  }, init);
}

const near = (actual: number, expected: number) =>
  expect(
    Math.abs(actual - expected),
    `${actual} vs ${expected}`,
  ).toBeLessThanOrEqual(1);

async function freeView(page: Page) {
  return page.evaluate(() => {
    const panel = document.getElementById("card")!.getBoundingClientRect();
    const phone = innerWidth <= 760;
    return {
      left: phone ? 0 : panel.right + 24,
      top: phone ? panel.bottom : 24,
      right: innerWidth,
      bottom: innerHeight,
    };
  });
}

test("R3.a a startup exception leaves all nine windows readable in order", async ({
  page,
  errors,
}) => {
  await page.addInitScript(() => {
    ResizeObserver.prototype.observe = () => {
      throw new Error("T4 forced startup error");
    };
  });
  await page.goto("/");
  await expect.poll(() => errors[0]).toContain("T4 forced startup error");
  errors.shift(); // Only the injected exception is expected.
  await expect(page.locator("html")).not.toHaveClass(/\bsheet\b/);
  await expect(page.locator(".zoom")).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  const wins = page.locator("[data-win]");
  await expect(wins).toHaveCount(9);
  const rows = await wins.evaluateAll((nodes) =>
    nodes.map((el) => el.getBoundingClientRect().toJSON()),
  );
  for (let i = 1; i < rows.length; i++)
    expect(rows[i].top).toBeGreaterThanOrEqual(rows[i - 1].bottom);
  for (const win of await wins.all()) {
    await expect(win.locator("h2")).toHaveCount(1);
    await expect(win.locator("img")).toHaveCount(1);
    for (const part of await win.locator("h2, .blurb, .chip, a, img").all()) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeVisible();
      await expect(part).toBeInViewport({ ratio: 0.99 });
    }
  }
});

test("R12.a CastleSiege starts beside the panel or just below the phone bar", async ({
  page,
  isMobile,
}) => {
  await openSheet(page);
  const view = await freeView(page);
  const castle = (await page
    .locator('[data-win="castlesiege"]')
    .boundingBox())!;
  const { z } = await camera(page);
  if (isMobile) {
    near(castle.x, 16);
    near(castle.y, view.top + 16);
    near(castle.width, view.right - 32);
  } else {
    expect(z).toBeCloseTo(
      Math.min(
        1,
        (view.right - view.left) / 620,
        (view.bottom - view.top) / 631,
      ),
      5,
    );
    expect(castle.x).toBeGreaterThanOrEqual(view.left - 1);
    expect(castle.y).toBeGreaterThanOrEqual(view.top - 1);
    expect(castle.x + castle.width).toBeLessThanOrEqual(view.right + 1);
    expect(castle.y + castle.height).toBeLessThanOrEqual(view.bottom + 1);
  }
  await expect(page.locator("#zPct")).toHaveText(`${Math.round(100 * z)}%`);
  await expect(page.locator(".zoom")).toBeInViewport({ ratio: 1 });
});

test("R12.a desktop starts 24 px inside the free view at 100%", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "Desktop start views");
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await openSheet(page);
    const view = await freeView(page);
    const castle = (await page
      .locator('[data-win="castlesiege"]')
      .boundingBox())!;
    expect((await camera(page)).z).toBe(1);
    near(castle.x, view.left + 24);
    near(castle.y, view.top + 24);
  }
});

test("R6.a pan by paper drag, wheel, arrows and pages", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop pointer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSheet(page);
  const castle = page.locator('[data-win="castlesiege"]');
  let { x, y } = (await castle.boundingBox())!;
  async function moved(dx: number, dy: number) {
    await frame(page);
    const box = (await castle.boundingBox())!;
    x += dx;
    y += dy;
    near(box.x, x);
    near(box.y, y);
  }
  await page.mouse.move(210, 8);
  await page.mouse.down();
  await page.mouse.move(310, 68, { steps: 5 });
  await page.mouse.up();
  await moved(100, 60);
  await page.mouse.wheel(20, 45);
  await expect
    .poll(async () => Math.round((await castle.boundingBox())!.y - y))
    .toBe(-45);
  await moved(-20, -45);
  await wheel(page, { deltaMode: 1, deltaX: 2, deltaY: -1 });
  await moved(-32, 16);
  const h = page.viewportSize()!.height;
  await wheel(page, { deltaMode: 2, deltaY: 1 });
  await moved(0, -h);
  await page.keyboard.press("PageUp");
  await moved(0, h);
  await page.keyboard.press("PageDown");
  await moved(0, -h);
  await page.keyboard.press("ArrowLeft");
  await moved(64, 0);
  await page.keyboard.press("ArrowUp");
  await moved(0, 64);
  await page.keyboard.press("ArrowRight");
  await moved(-64, 0);
  await page.keyboard.press("ArrowDown");
  await moved(0, -64);
});

test("R6.b Ctrl, Meta and Safari gesture zoom keep the anchor under the pointer", async ({
  page,
}) => {
  await openSheet(page);
  const start = await camera(page);
  const pointer = { clientX: 275, clientY: 210 };
  const anchored = async (scale: number) => {
    const c = await camera(page);
    expect(c.z).toBeCloseTo(start.z * scale, 5);
    near(c.x + (275 - start.x) * scale, 275);
    near(c.y + (210 - start.y) * scale, 210);
  };
  expect(await wheel(page, { ...pointer, deltaY: -20, ctrlKey: true })).toBe(
    true,
  );
  await anchored(Math.exp(0.2));
  await wheel(page, { ...pointer, deltaY: 20, metaKey: true });
  await anchored(1);
  await page.evaluate((p) => {
    const vp = document.getElementById("vp")!;
    for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
      vp.dispatchEvent(Object.assign(new Event(type), p, { scale: 1.25 }));
      if (type === "gesturechange")
        vp.dispatchEvent(
          new WheelEvent("wheel", { ...p, ctrlKey: true, deltaY: 80 }),
        );
    }
  }, pointer);
  await anchored(1.25);
});

test("R6 the keys and buttons use the new view center after resize", async ({
  page,
}) => {
  await openSheet(page);
  await wheel(page, { deltaX: 200 });
  await page.setViewportSize({ width: 844, height: 390 });
  await frame(page);
  await frame(page);
  await page.locator("#zFit").click();
  const fit = await camera(page);
  const view = await freeView(page);
  near(fit.x + 1660 * fit.z, (view.left + 844) / 2);
  near(fit.y + 797 * fit.z, (view.top + 390) / 2);
  await page.keyboard.press("+");
  const zoom = await camera(page);
  expect(zoom.z).toBeCloseTo(fit.z * 1.25, 5);
  near(zoom.x + (422 - fit.x) * 1.25, 422);
  near(zoom.y + (195 - fit.y) * 1.25, 195);
  await page.locator("#zOut").click();
  const back = await camera(page);
  near(back.x, fit.x);
  near(back.y, fit.y);
  expect(back.z).toBeCloseTo(fit.z, 5);
});

test("R6.c the camera pans 20000 px in either direction on both axes", async ({
  page,
}) => {
  await openSheet(page);
  const start = await camera(page);
  for (const distance of [20000, -20000]) {
    await wheel(page, { deltaX: distance, deltaY: -distance });
    const c = await camera(page);
    near(c.x, start.x - distance);
    near(c.y, start.y + distance);
    await wheel(page, { deltaX: -distance, deltaY: distance });
  }
});

test("R6.d wheel, keys and buttons stop at 10% and 160%", async ({ page }) => {
  await openSheet(page);
  for (const input of ["wheel", "key", "button"]) {
    for (const zoomIn of [false, true]) {
      await page.evaluate(
        ({ input, zoomIn }) => {
          const vp = document.getElementById("vp")!;
          const key = zoomIn ? "+" : "-";
          const button = document.getElementById(zoomIn ? "zIn" : "zOut")!;
          for (let i = 0; i < 15; i++) {
            if (input === "button") button.click();
            if (input === "key")
              vp.dispatchEvent(
                new KeyboardEvent("keydown", { key, bubbles: true }),
              );
            if (input === "wheel")
              vp.dispatchEvent(
                new WheelEvent("wheel", {
                  ctrlKey: true,
                  deltaY: zoomIn ? -1000 : 1000,
                }),
              );
          }
        },
        { input, zoomIn },
      );
      expect((await camera(page)).z, input).toBeCloseTo(zoomIn ? 1.6 : 0.1, 5);
      await expect(page.locator("#zPct")).toHaveText(zoomIn ? "160%" : "10%");
    }
  }
});

test("R6.e Fit shows all home windows in the free view", async ({ page }) => {
  await openSheet(page);
  await wheel(page, { deltaX: 20000, deltaY: -20000 });
  await page.getByRole("button", { name: "Zoom to fit" }).click();
  await frame(page);
  const view = await freeView(page);
  const boxes = await page
    .locator("[data-win]")
    .evaluateAll((nodes) =>
      nodes.map((el) => el.getBoundingClientRect().toJSON()),
    );
  expect(boxes).toHaveLength(9);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(view.left - 1);
    expect(box.top).toBeGreaterThanOrEqual(view.top - 1);
    expect(box.right).toBeLessThanOrEqual(view.right + 1);
    expect(box.bottom).toBeLessThanOrEqual(view.bottom + 1);
  }
});

test("R6.e Fit centers a distant window and its neighbors at 10%", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 360, "360 × 640 phone");
  await openSheet(page);
  // At 100%, move the pointer 100 px and the paper 4,900 px the other way.
  const start = await camera(page);
  await wheel(page, { ctrlKey: true, deltaY: 100 * Math.log(start.z) });
  const zoom = await camera(page);
  await wheel(page, { deltaX: zoom.x + 2360, deltaY: zoom.y - 80 });
  await frame(page);
  await page.mouse.move(120, 180);
  await page.mouse.down();
  await page.mouse.move(220, 180);
  await wheel(page, { deltaX: 4900 });
  const dragged = await camera(page);
  await page.mouse.up();
  await frame(page);
  const insta = (await page.locator('[data-win="instacad"]').boundingBox())!;
  near((insta.x - dragged.x) / dragged.z, 7400);
  await page.locator("#zFit").click();
  const c = await camera(page);
  const view = await freeView(page);
  expect(c.z).toBeCloseTo(0.1, 5);
  near(c.x + 4160 * c.z, (view.left + view.right) / 2);
  near(c.y + 797 * c.z, (view.top + view.bottom) / 2);
});

test("R6.f focus in a window cannot scroll the sheet or document", async ({
  page,
}) => {
  await openSheet(page);
  await wheel(page, { deltaX: -20000, deltaY: -20000 });
  const before = await camera(page);
  const checked = await page.evaluate(async () => {
    const vp = document.getElementById("vp")!;
    const doc = document.scrollingElement!;
    const controls = document.querySelectorAll<HTMLElement>(
      "[data-win] :is(a, button)",
    );
    for (const control of controls) {
      control.focus();
      await new Promise(requestAnimationFrame);
      if (
        document.activeElement !== control ||
        vp.scrollLeft ||
        vp.scrollTop ||
        doc.scrollLeft ||
        doc.scrollTop
      )
        throw new Error(`Focus or scroll failed at ${control.outerHTML}`);
    }
    return controls.length;
  });
  expect(checked).toBeGreaterThanOrEqual(9);
  // R17: focus moves the camera while both native scroll positions stay zero.
  expect(await camera(page)).not.toEqual(before);
});

// R7.a: count in the page. Keep Playwright locator measurements outside the interval.
async function countReads(page: Page) {
  return page.evaluateHandle(() => {
    const reads: string[] = [];
    for (const proto of [
      Element.prototype,
      HTMLElement.prototype,
      Range.prototype,
      window,
    ]) {
      for (const [name, descriptor] of Object.entries(
        Object.getOwnPropertyDescriptors(proto),
      )) {
        const { get, value } = descriptor;
        if (get && /^(offset|client|scroll)/.test(name)) {
          Object.defineProperty(proto, name, {
            ...descriptor,
            get() {
              reads.push(name);
              return get.call(this);
            },
          });
        }
        if (name === "getBoundingClientRect" || name === "getClientRects") {
          Object.defineProperty(proto, name, {
            ...descriptor,
            value() {
              reads.push(name);
              return value.call(this);
            },
          });
        }
      }
    }
    const el = document.body;
    el.getClientRects();
    el.getBoundingClientRect();
    void el.offsetWidth;
    void el.clientWidth;
    void el.scrollTop;
    if (reads.length < 5) throw new Error("Incomplete layout counters");
    reads.length = 0;
    return reads;
  });
}

async function touchAt(page: Page, y: number) {
  const session = await page.context().newCDPSession(page);
  return (
    type: "touchStart" | "touchMove" | "touchCancel" | "touchEnd",
    ...xs: number[]
  ) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xs.map((x, id) => ({ x, y, id })),
    });
}

test("R6.b, R6.d, R7.a a pan on a still becomes a pinch without layout reads", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  await openSheet(page);
  const touch = await touchAt(page, 270);
  expect(
    await page.evaluate(() => document.elementFromPoint(100, 270)?.tagName),
  ).toBe("IMG");
  const start = await camera(page);
  const reads = await countReads(page);
  await touch("touchStart", 100);
  await touch("touchMove", 140);
  const pan = await camera(page);
  near(pan.x, start.x + 40);
  await touch("touchStart", 140, 220);
  await touch("touchMove", 120, 280);
  const pinch = await camera(page);
  expect(pinch.z).toBeCloseTo(2 * start.z, 4);
  near(pinch.x + 2 * (180 - pan.x), 200);
  near(pinch.y + 2 * (270 - pan.y), 270);
  await touch("touchMove", 40, 320);
  expect((await camera(page)).z).toBeCloseTo(1.6, 5);
  await touch("touchMove", 176, 184);
  expect((await camera(page)).z).toBeCloseTo(0.1, 5);
  await touch("touchCancel");
  const canceled = await camera(page);
  await touch("touchStart", 100);
  await touch("touchMove", 150);
  near((await camera(page)).x, canceled.x + 50);
  await touch("touchEnd");
  expect(await reads.jsonValue()).toEqual([]);
});

test("Go/no-go 1 a pinch writes each new ring width only on the focused window", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  await openSheet(page);
  const writes = await page.evaluateHandle(() => {
    const world = document.getElementById("world")!;
    const win = world.querySelector<HTMLElement>("[data-win]")!;
    const rings = { world: [] as string[], focused: [] as string[] };
    const set = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function (
      name,
      value,
      priority,
    ) {
      if (name === "--ring") {
        if (this === world.style) rings.world.push(value!);
        if (this === win.style) rings.focused.push(value!);
      }
      set.call(this, name, value, priority);
    };
    win.focus({ preventScroll: true });
    return rings;
  });
  const start = await camera(page);
  const touch = await touchAt(page, 270);
  await touch("touchStart", 100);
  await touch("touchStart", 100, 200);
  for (const x of [230, 240, 250, 300]) {
    await touch("touchMove", 100, x);
    expect((await camera(page)).z).toBeCloseTo((start.z * (x - 100)) / 100, 4);
  }
  await touch("touchCancel");
  expect(await writes.jsonValue()).toEqual({
    world: [],
    focused: ["4px", "3px", "2px"],
  });
});

test("R7.a, R7.b a 64-move pan has at most eight layouts and input reads none", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== "chromium" || isMobile, "Chromium desktop CDP");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSheet(page);
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  async function layouts() {
    const { metrics } = await session.send("Performance.getMetrics");
    return metrics.find((m) => m.name === "LayoutCount")!.value;
  }
  const start = await camera(page);
  await page.mouse.move(210, 8);
  const reads = await countReads(page);
  const before = await layouts();
  await page.mouse.down();
  await page.mouse.move(402, 136, { steps: 64 });
  await page.mouse.up();
  const pan = await camera(page);
  near(pan.x, start.x + 192);
  near(pan.y, start.y + 128);
  expect((await layouts()) - before).toBeLessThanOrEqual(8);
  await wheel(page, { deltaX: 40 });
  await wheel(page, { deltaY: 30, ctrlKey: true, clientX: 225, clientY: 10 });
  expect((await camera(page)).z).toBeLessThan(pan.z);
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => document.getElementById("zFit")!.click());
  await frame(page);
  expect(await reads.jsonValue()).toEqual([]);
});

test("R8.a the grid repeats to every corner with the major lines through the origin", async ({
  page,
}) => {
  await openSheet(page);
  for (const z of [0.1, 1, 1.6]) {
    await wheel(page, {
      ctrlKey: true,
      deltaY: 100 * Math.log((await camera(page)).z / z),
    });
    for (const x of [-50000, 50000]) {
      for (const y of [-30000, 30000]) {
        const from = await camera(page);
        await wheel(page, { deltaX: from.x - x, deltaY: from.y - y });
        const c = await camera(page);
        near(c.x, x);
        near(c.y, y);
        expect(c.z).toBeCloseTo(z, 4);
        const grid = await page.evaluate(() => {
          const vp = document.getElementById("vp")!;
          const box = vp.getBoundingClientRect();
          const css = getComputedStyle(vp);
          const pairs = (value: string) =>
            value
              .split(",")
              .map((pair) => pair.trim().split(" ").map(parseFloat));
          return {
            covers:
              box.left <= 0 &&
              box.top <= 0 &&
              box.right >= innerWidth &&
              box.bottom >= innerHeight,
            gradients: css.backgroundImage.match(/linear-gradient/g)?.length,
            repeat: css.backgroundRepeat
              .split(",")
              .every((mode) => mode.trim() === "repeat"),
            sizes: pairs(css.backgroundSize),
            positions: pairs(css.backgroundPosition),
          };
        });
        expect(grid.covers && grid.repeat).toBe(true);
        expect(grid.gradients).toBe(4);
        // Minor lines under 8 px apart fold into the major lines (main.ts).
        const minor = 24 * z < 8 ? 120 : 24;
        for (const [i, step] of [120, 120, minor, minor].entries()) {
          const [w, h] = grid.sizes[i];
          expect(w).toBeCloseTo(step * z, 2);
          expect(h).toBeCloseTo(step * z, 2);
          const [left, top] = grid.positions[i % grid.positions.length];
          near(left + Math.round((c.x - left) / w) * w, c.x);
          near(top + Math.round((c.y - top) / h) * h, c.y);
        }
      }
    }
  }
});

// Fix only event timestamps. The real pointer still has to acquire and release capture.
async function fixFlickTimes(page: Page) {
  await page.evaluate(() => {
    for (const [type, value] of [
      ["pointerdown", 0],
      ["pointermove", 40],
      ["pointerup", 44],
    ] as const)
      window.addEventListener(
        type,
        (e) => Object.defineProperty(e, "timeStamp", { value }),
        { once: true, capture: true },
      );
  });
}

async function flick(page: Page) {
  await page.mouse.move(210, 8);
  await fixFlickTimes(page);
  await page.mouse.down();
  await page.mouse.move(330, 8);
  await page.mouse.up();
}

function watchHint(page: Page) {
  return page.evaluateHandle(() => {
    const world = document.getElementById("world")!;
    const hints: string[] = [];
    function sample() {
      const hint = getComputedStyle(world).willChange;
      // Keep every frame without the hint so a two-frame rebuild fails.
      if (hint !== "transform" || hints.at(-1) !== hint) hints.push(hint);
      requestAnimationFrame(sample);
    }
    sample();
    return hints;
  });
}

test("Go/no-go 1 keeps will-change at rest and through a press, pan and glide", async ({
  page,
  isMobile,
}) => {
  test.skip(
    !isMobile && page.viewportSize()!.width !== 1280,
    "Phone or 1280 × 800",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openSheet(page);
  const hints = await watchHint(page);
  const start = await camera(page);
  const touch = isMobile ? await touchAt(page, 8) : undefined;
  if (!touch) await page.mouse.move(210, 8);
  await fixFlickTimes(page);
  if (touch) await touch("touchStart", 210);
  else await page.mouse.down();
  expect(await camera(page)).toEqual(start);

  if (touch) await touch("touchMove", 330);
  else await page.mouse.move(330, 8);
  const release = start.x + 120;
  near((await camera(page)).x, release);
  await frame(page);
  await frame(page);

  if (touch) await touch("touchEnd");
  else await page.mouse.up();
  await frame(page);
  expect((await camera(page)).x).toBeGreaterThan(release);
  const end = release + (3000 - 20) * 0.18;
  await expect.poll(async () => (await camera(page)).x).toBeCloseTo(end, 2);
  await frame(page);
  await frame(page);
  expect(await hints.jsonValue()).toEqual(["transform"]);
});

test("Go/no-go 1 waits for a pinch or minimap release before rebuilding once", async ({
  page,
  isMobile,
}) => {
  await openSheet(page);
  const start = await camera(page);
  const hints = await watchHint(page);
  const touch = isMobile ? await touchAt(page, 270) : undefined;
  if (touch) {
    await touch("touchStart", 100);
    await touch("touchStart", 100, 200);
    await touch("touchMove", 100, 250);
  } else {
    const box = (await page.locator("#mini").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await wheel(page, { ctrlKey: true, deltaY: -20 });
  }
  expect((await camera(page)).z).toBeGreaterThan(start.z);
  await frame(page);
  await frame(page);
  expect(await hints.jsonValue()).toEqual(["transform"]);

  if (touch) await touch("touchEnd");
  else await page.mouse.up();
  // A minimap release can pan once before the idle frame. The sampler runs before render.
  for (let i = 0; i < 4; i++) await frame(page);
  expect(await hints.jsonValue()).toEqual(["transform", "auto", "transform"]);
});

test("Go/no-go 1 drops will-change for one frame after wheel movement stops", async ({
  page,
}) => {
  await openSheet(page);
  const hints = await page.evaluate(async () => {
    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const zoom = { ctrlKey: true, deltaY: 10 };
    const pan = { deltaX: 20 };
    const samples: string[] = [];
    for (const input of [zoom, zoom, pan, null, null, pan, null, null]) {
      if (input) vp.dispatchEvent(new WheelEvent("wheel", input));
      await new Promise(requestAnimationFrame);
      samples.push(getComputedStyle(world).willChange);
    }
    return samples;
  });
  expect(hints).toEqual([
    "transform",
    "transform",
    "transform",
    "auto",
    "transform",
    "transform",
    "transform",
    "transform",
  ]);
});

test("R15.a reduced motion stops at release and Fit finishes in one frame", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSheet(page);
  const start = await camera(page);
  await flick(page);
  near((await camera(page)).x, start.x + 120);
  near((await camera(page)).x, start.x + 120);
  const view = await freeView(page);
  const fit = await page.evaluate(async () => {
    document.getElementById("zFit")!.click();
    await new Promise(requestAnimationFrame);
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return { x: m.e, y: m.f, z: m.a };
  });
  expect(fit.z).toBeCloseTo(
    Math.min((view.right - view.left) / 2600, (view.bottom - view.top) / 1434),
    5,
  );
  near(fit.x + 1660 * fit.z, (view.left + view.right) / 2);
  near(fit.y + 797 * fit.z, (view.top + view.bottom) / 2);
  expect(await camera(page)).toEqual(fit);
});

test("R15.b enabling reduced motion finishes a glide in one frame and keeps will-change", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openSheet(page);
  const hints = await watchHint(page);
  const start = await camera(page);
  await flick(page);
  const release = start.x + 120;
  const end = release + (3000 - 20) * 0.18;
  await frame(page);
  const during = await camera(page);
  expect(during.x).toBeGreaterThan(release);
  expect(during.x).toBeLessThan(end);
  await page.emulateMedia({ reducedMotion: "reduce" });
  near((await camera(page)).x, end);
  await frame(page);
  expect(await hints.jsonValue()).toEqual(["transform"]);
});
