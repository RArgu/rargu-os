import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const castle = '[data-win="castlesiege"]';
const near = (a: number, b: number) =>
  expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(1);

async function state(page: Page) {
  return page.evaluate(async (selector) => {
    await new Promise(requestAnimationFrame);
    const win = document.querySelector(selector)!;
    const { x, y } = win.getBoundingClientRect();
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return {
      x,
      y,
      position: getComputedStyle(win).translate,
      camera: { x: m.e, y: m.f, z: m.a },
    };
  }, castle);
}

// Use public wheel input to keep the press clear of the edge zones at each zoom.
async function position(page: Page, z: number, x = 260) {
  const { camera: c } = await state(page);
  await page.evaluate(
    ({ c, z, x }) => {
      const vp = document.getElementById("vp")!;
      vp.dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          deltaY: 100 * Math.log(c.z / z),
        }),
      );
      vp.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: (c.x / c.z + 360) * z - x,
          deltaY: (c.y / c.z + 100) * z - 180,
        }),
      );
    },
    { c, z, x },
  );
  const start = await state(page);
  expect(start.camera.z).toBeCloseTo(z, 5);
  near(start.x, x);
  near(start.y, 180);
  return start;
}

async function touches(page: Page) {
  const session = await page.context().newCDPSession(page);
  return async (
    type: "touchStart" | "touchMove" | "touchCancel" | "touchEnd",
    ...points: number[][]
  ) => {
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
    // Chrome delivers touch moves at the start of the next frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
  };
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await state(page);
});

test("R7.a, R7.b a 64-move drag reads no layout and adds at most five layouts", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== "chromium" || isMobile, "Chromium desktop CDP");
  // 018: hold the demo chunks, so the layout budget measures the sheet's drag, not demo ticks.
  await page.route(
    "**/assets/{castlewars,pentimento,instacad,crawler,insider}-*",
    () => {},
  );
  const start = await position(page, 1);
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  async function layouts() {
    const { metrics } = await session.send("Performance.getMetrics");
    return metrics.find((m) => m.name === "LayoutCount")!.value;
  }
  await page.mouse.move(300, 196);
  const reads = await page.evaluateHandle(() => {
    const log: string[] = [];
    for (const proto of [
      Element.prototype,
      HTMLElement.prototype,
      Range.prototype,
      window,
    ]) {
      for (const [name, desc] of Object.entries(
        Object.getOwnPropertyDescriptors(proto),
      )) {
        const key =
          desc.get && /^(offset|scroll|client)/.test(name)
            ? "get"
            : /^(getBoundingClientRect|getClientRects)$/.test(name)
              ? "value"
              : null;
        if (!key) continue;
        const original = desc[key];
        Object.defineProperty(proto, name, {
          ...desc,
          [key](this: unknown) {
            log.push(name);
            return original.call(this);
          },
        });
      }
    }
    const el = document.body;
    el.getClientRects();
    el.getBoundingClientRect();
    void el.offsetWidth;
    void el.clientWidth;
    void el.scrollTop;
    if (log.length < 5) throw new Error("Incomplete layout counters");
    log.length = 0;
    return log;
  });
  const before = await layouts();
  await page.mouse.down();
  await page.mouse.move(492, 324, { steps: 64 });
  await page.mouse.up();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  expect(await reads.jsonValue()).toEqual([]);
  expect((await layouts()) - before).toBeLessThanOrEqual(5);
  const end = await state(page);
  near(end.x, start.x + 192);
  near(end.y, start.y + 128);
  expect(end.camera).toEqual(start.camera);
});

test("R9.a, R9.b the grab holds at every zoom and stops on release without rotation", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse");
  const win = page.locator(castle);
  for (const z of [0.1, 0.62, 1, 1.6]) {
    const start = await position(page, z);
    const x = Math.round(start.x + 60 * z);
    const y = Math.round(start.y + 16 * z);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(win).toHaveCSS("box-shadow", /14px 18px/);
    await expect(win).toHaveCSS("transition-duration", "0s");
    for (const [dx, dy] of [
      [20, 10],
      [40, -30],
      [70, 80],
    ]) {
      await page.mouse.move(x + dx, y + dy);
      const s = await state(page);
      near(s.x, start.x + dx);
      near(s.y, start.y + dy);
      expect(s.camera).toEqual(start.camera);
      await expect(win).toHaveCSS("rotate", "none");
      await expect(win).toHaveCSS("transform", "none");
    }
    await page.mouse.move(x + 130, y + 20);
    await page.mouse.up();
    for (let i = 0; i < 4; i++) {
      const s = await state(page);
      near(s.x, start.x + 130);
      near(s.y, start.y + 20);
      expect(s.camera).toEqual(start.camera);
    }
    await expect(win).toHaveCSS("box-shadow", /5px 5px/);
    await expect(win).toHaveCSS("rotate", "none");
    await expect(win).toHaveCSS("transform", "none");
    await win.locator(".home").evaluate((el: HTMLElement) => el.click());
  }
});

test("R9, R13 a pen drag stops on lost capture", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== "chromium" || isMobile, "Desktop pen via CDP");
  const start = await position(page, 1);
  const session = await page.context().newCDPSession(page);
  const pen = (
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    x: number,
  ) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      x,
      y: 195,
    });
  const captured = await page.evaluateHandle(() => {
    const capture = {
      release(): void {
        throw new Error("No captured pen");
      },
    };
    document.addEventListener("gotpointercapture", (e) => {
      const target = e.target as Element;
      if (e.pointerType === "pen")
        capture.release = () => target.releasePointerCapture(e.pointerId);
    });
    return capture;
  });
  await pen("mousePressed", 300);
  await pen("mouseMoved", 360);
  near((await state(page)).x, start.x + 60);
  await captured.evaluate((c) => c.release());
  await pen("mouseMoved", 450);
  await pen("mouseReleased", 450);
  const end = await state(page);
  near(end.x, start.x + 60);
  expect(end.camera).toEqual(start.camera);
  await expect(page.locator("#vp")).not.toHaveClass(/\bpanning\b/);
});

test("R9.c, R13 a still 300 ms bar press in the edge zone moves neither the sheet nor the window", async ({
  page,
  isMobile,
}) => {
  test.skip(
    ![390, 1280].includes(page.viewportSize()!.width),
    "Phone and desktop",
  );
  // R9.c: the phone starts in the top zone. Use the left zone on desktop.
  const start = isMobile ? await state(page) : await position(page, 1, 190);
  const x = Math.round(start.x + 32);
  const y = Math.round(start.y + 13);
  const touch = isMobile ? await touches(page) : null;
  if (touch) await touch("touchStart", [x, y]);
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await expect(page.locator(castle)).toHaveClass(/\bheld\b/);
  await page.waitForTimeout(300);
  expect(await state(page)).toEqual(start);
  if (touch) await touch("touchEnd");
  else await page.mouse.up();
  expect(await state(page)).toEqual(start);
});

test("R9.a a small mouse drag keeps the grab point under the pointer", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse");
  const start = await position(page, 1);
  await page.mouse.move(300, 196);
  await page.mouse.down();
  await page.mouse.move(305, 196);
  near((await state(page)).x, start.x + 5);
  expect((await state(page)).camera).toEqual(start.camera);
  await page.mouse.up();
});

test("R9.c 20 px inside the right edge moves the camera 420 px in one second", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse");
  await position(page, 0.62);
  const right = page.viewportSize()!.width - 36;
  await page.mouse.move(300, 190);
  await page.mouse.down();
  await page.mouse.move(right, 240);
  const result = await page.evaluate(
    async ({ castle, right }) => {
      const win = document.querySelector(castle)!;
      const world = document.getElementById("world")!;
      const cameraX = () => new DOMMatrix(world.style.transform).e;
      const tick = () =>
        new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const start = await tick();
      const x = cameraX();
      let error = 0;
      let elapsed = 0;
      do {
        const r = win.getBoundingClientRect();
        error = Math.max(
          error,
          Math.abs(r.x + 40 - right),
          Math.abs(r.y + 10 - 240),
        );
        elapsed = (await tick()) - start;
      } while (elapsed < 1000);
      return { distance: x - cameraX(), error };
    },
    { castle, right },
  );
  await page.mouse.up();
  expect(result.error).toBeLessThanOrEqual(1);
  expect(result.distance).toBeGreaterThanOrEqual(336);
  expect(result.distance).toBeLessThanOrEqual(504);
  const end = await state(page);
  near(end.x + 40, right);
  expect((await state(page)).camera).toEqual(end.camera);
});

test("R9.d pressing and tabbing raise overlapping windows in place", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop overlap");
  await position(page, 0.35, 250);
  const order = () =>
    page
      .locator("[data-win]")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-win")));
  const front = () =>
    page.evaluate(() =>
      document
        .elementFromPoint(530, 260)
        ?.closest("[data-win]")
        ?.getAttribute("data-win"),
    );
  const before = await order();
  await page.mouse.move(300, 186);
  await page.mouse.down();
  await page.mouse.move(400, 186);
  await page.mouse.up();
  await state(page);
  expect(await front()).toBe("castlesiege");
  await page.mouse.click(620, 268);
  expect(await front()).toBe("castlewars");
  expect(await order()).toEqual(before);
  await page.locator("#reset").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(castle)).toBeFocused();
  expect(await front()).toBe("castlesiege");
  expect(await order()).toEqual(before);
});

test("R9.e Home button and double-click each reset the bar in one frame", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse double-click");
  const start = await position(page, 0.6);
  for (const button of [true, false]) {
    await page.mouse.move(300, 190);
    await page.mouse.down();
    await page.mouse.move(340, 230);
    await page.mouse.up();
    near((await state(page)).x, start.x + 40);
    if (button) await page.locator(castle + " .home").click();
    else await page.mouse.dblclick(340, 230);
    const home = await state(page);
    near(home.x, start.x);
    near(home.y, start.y);
  }
});

test("R9.f the phone start view has 24 CSS px targets on all nine bars", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  const targets = await page
    .locator(".bar, .bar button:visible")
    .evaluateAll((nodes) =>
      nodes.map((el) => {
        const { width, height } = el.getBoundingClientRect();
        const css = getComputedStyle(el);
        return { width, height, sheetHeight: parseFloat(css.height) };
      }),
    );
  expect(targets.length).toBeGreaterThanOrEqual(18);
  for (const target of targets) {
    expect(target.sheetHeight).toBeCloseTo(44, 1);
    expect(target.width).toBeGreaterThanOrEqual(24);
    expect(target.height).toBeGreaterThanOrEqual(24);
  }
});

test("R9.g a touch pans from a bar shorter than 24 CSS px", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const start = await position(page, 0.4, 60);
  const bar = (await page.locator(castle + " .bar").boundingBox())!;
  expect(bar.height).toBeLessThan(24);
  const touch = await touches(page);
  await touch("touchStart", [110, 190]);
  await touch("touchMove", [175, 220]);
  await touch("touchEnd");
  const end = await state(page);
  near(end.camera.x, start.camera.x + 65);
  near(end.camera.y, start.camera.y + 30);
  near(end.x, start.x + 65);
  near(end.y, start.y + 30);
});

test("R9, R13 a second finger cannot pinch a drag and cancel releases the sheet", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch profiles");
  const start = await position(page, 0.6, 60);
  const touch = await touches(page);
  await page.evaluate(() => {
    document.getElementById("world")!.append(document.createElement("iframe"));
  });
  await touch("touchStart", [110, 195]);
  await touch("touchMove", [140, 210]);
  await touch("touchStart", [140, 210], [230, 290]);
  await touch("touchMove", [200, 240], [310, 380]);
  const held = await state(page);
  expect(held.camera).toEqual(start.camera);
  near(held.x, start.x + 90);
  near(held.y, start.y + 45);
  await expect(page.locator("iframe")).toHaveCSS("pointer-events", "none");
  await touch("touchCancel");
  await expect(page.locator("iframe")).toHaveCSS("pointer-events", "auto");
  await expect(page.locator(castle)).not.toHaveClass(/\bheld\b/);
  await touch("touchStart", [105, 330]);
  await touch("touchMove", [145, 330]);
  near((await state(page)).camera.x, start.camera.x + 40);
  await touch("touchEnd");
});

test("R9, R13 movement on a bar button drags and movement on a link pans without a click", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const start = await position(page, 0.6, isMobile ? -65 : 260);
  const touch = isMobile ? await touches(page) : null;
  const win = page.locator(castle);
  const home = win.locator(".home");
  const link = win.locator("a").first();
  const clicks = await win.evaluateHandle((el) => {
    const count = { links: 0 };
    el.querySelector("a")!.addEventListener("click", (e) => {
      e.preventDefault();
      count.links++;
    });
    return count;
  });
  async function pressAndMove(control: typeof home) {
    const box = (await control.boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    if (touch) {
      await touch("touchStart", [x, y]);
      for (const dx of [10, 20, 30]) await touch("touchMove", [x - dx, y]);
      // A fast release makes Chrome drop the next tap (fling cancel).
      await page.waitForTimeout(200);
      await touch("touchEnd");
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 30, y, { steps: 3 });
      await page.mouse.up();
    }
  }
  await pressAndMove(home);
  const moved = await state(page);
  near(moved.x, start.x - 30);
  expect(moved.camera).toEqual(start.camera);
  if (touch) await home.tap();
  else await home.click();
  near((await state(page)).x, start.x);
  const beforeLink = touch ? await position(page, 0.6, 10) : start;
  await pressAndMove(link);
  near((await state(page)).camera.x, beforeLink.camera.x - 30);
  expect((await clicks.jsonValue()).links).toBe(0);
  if (touch) await link.tap();
  else await link.click();
  expect((await clicks.jsonValue()).links).toBe(1);
});
