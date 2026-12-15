import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const castle = '[data-win="castlesiege"]';
const frame = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));

async function openSheet(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator(castle + " img")
    .evaluateAll((images) =>
      Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
    );
  await frame(page);
  return page.locator(castle);
}

async function sheetState(page: Page) {
  return page.evaluate(async (selector) => {
    await new Promise(requestAnimationFrame);
    const win = document.querySelector(selector)!;
    const { x, y, width, height } = win.getBoundingClientRect();
    return {
      x,
      y,
      width,
      height,
      camera: document.getElementById("world")!.style.transform,
    };
  }, castle);
}

async function fullView(page: Page) {
  const win = page.locator(castle);
  await expect(win).toHaveAttribute("popover", "manual");
  expect(
    await win.evaluate(
      (el) => el.matches(":popover-open") && el.parentElement?.id === "world",
    ),
  ).toBe(true);
  expect(await win.boundingBox()).toEqual({
    x: 0,
    y: 0,
    ...page.viewportSize()!,
  });
}

async function restored(
  page: Page,
  before: Awaited<ReturnType<typeof sheetState>>,
) {
  const win = page.locator(castle);
  await expect(win).toHaveAttribute("role", "region");
  await expect(win).not.toHaveAttribute("aria-modal");
  await expect(win).not.toHaveAttribute("popover");
  await expect(
    win.getByRole("button", { name: "Expand CastleSiege" }),
  ).toBeFocused();
  await expect(page.locator("[inert]")).toHaveCount(0);
  expect(await sheetState(page)).toEqual(before);
}

// Pause at ready so a busy worker cannot miss a short animation.
async function motion(page: Page) {
  test.skip(
    !(await page.evaluate(() => !!document.startViewTransition)),
    "No same-page View Transitions",
  );
  return page.evaluateHandle(() => {
    const start = document.startViewTransition.bind(document);
    let current: ViewTransition;
    document.startViewTransition = (update) => {
      current = start(update);
      current.ready.then(() => {
        for (const a of document.getAnimations()) a.pause();
      });
      return current;
    };
    return {
      async seek(end = false) {
        await current.ready;
        const animations = document.getAnimations();
        if (!animations.length) throw new Error("No transition animations");
        for (const a of animations) {
          const duration = Number(a.effect!.getComputedTiming().endTime);
          a.currentTime = end ? duration - 1 : duration / 2;
        }
        await new Promise(requestAnimationFrame);
      },
      async finish() {
        for (const a of document.getAnimations()) a.play();
        await current.finished;
        await new Promise(requestAnimationFrame);
      },
      box(name: string) {
        const css = getComputedStyle(
          document.documentElement,
          `::view-transition-group(${name})`,
        );
        const m = new DOMMatrix(css.transform);
        // The transform applies around transform-origin, not the top-left corner.
        const [ox, oy] = css.transformOrigin.split(" ").map(parseFloat);
        return {
          x: ox - m.a * ox + m.e,
          y: oy - m.d * oy + m.f,
          width: parseFloat(css.width) * m.a,
          height: parseFloat(css.height) * m.d,
        };
      },
    };
  });
}

test("R14.a a window dragged at 62% fills the top layer and returns to its place", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 desktop");
  const win = await openSheet(page);
  await page.locator("#vp").evaluate((el) =>
    el.dispatchEvent(
      new WheelEvent("wheel", {
        ctrlKey: true,
        deltaY: -100 * Math.log(0.62),
        clientX: 640,
        clientY: 400,
      }),
    ),
  );
  await expect(page.locator("#zPct")).toHaveText("62%");
  const start = await sheetState(page);
  await page.mouse.move(start.x + 100, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(start.x + 140, start.y + 40);
  await page.mouse.up();
  const moved = await sheetState(page);
  expect(moved.x - start.x).toBeCloseTo(40, 1);
  expect(moved.y - start.y).toBeCloseTo(30, 1);
  await win.locator(".expand").click();
  await expect(win).toHaveAttribute("role", "dialog");
  await fullView(page);
  await expect(win).not.toHaveClass(/\bresizing\b/);
  await page.keyboard.press("Escape");
  await restored(page, moved);
});

type Box = { x: number; y: number; width: number; height: number };
const shot = async (page: Page) =>
  (await page.screenshot({ scale: "css" })).toString("base64");

// R14.b: compare actual pixels. The full-view outer shadow lies offscreen.
async function difference(
  page: Page,
  first: string,
  second: string,
  box: Box,
  strip: boolean,
) {
  return page.evaluate(
    async ({ first, second, box, strip }) => {
      const pixels = async (png: string) => {
        const img = new Image();
        img.src = "data:image/png;base64," + png;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        return new Uint32Array(
          ctx.getImageData(0, 0, img.width, img.height).data.buffer,
        );
      };
      const [a, b] = await Promise.all([pixels(first), pixels(second)]);
      const offset = strip && box.width < innerWidth ? 5 : 0;
      const left = Math.ceil(box.x) + offset;
      const top = Math.ceil(box.y) + offset;
      const right = Math.floor(box.x + box.width) + offset;
      const bottom = Math.floor(box.y + box.height) + offset;
      let count = 0,
        changed = 0,
        outside = 0;
      for (let y = 0; y < innerHeight; y++) {
        for (let x = 0; x < innerWidth; x++) {
          const i = y * innerWidth + x;
          if (x < left || y < top || x >= right || y >= bottom) {
            if (a[i] !== b[i]) outside++;
            continue;
          }
          if (strip && x < right - 5 && y < bottom - 5) continue;
          count++;
          if (a[i] !== b[i]) changed++;
        }
      }
      return { count, changed, outside };
    },
    { first, second, box, strip },
  );
}

test("R14.b desktop growth and shrink keep the grid out and the shadow through the last frame", async ({
  page,
  browserName,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 desktop");
  test.skip(
    browserName !== "chromium",
    "Headless Firefox and WebKit on Windows do not draw view transitions in screenshots, even on a minimal page (build-T8.md)",
  );
  const win = await openSheet(page);
  const animation = await motion(page);
  // Align the 100% window with whole pixels for the five-pixel strip.
  const start = await sheetState(page);
  await page.locator("#vp").evaluate(
    (el, start) =>
      el.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: start.x - 340,
          deltaY: start.y - 90,
        }),
      ),
    start,
  );
  const small = await sheetState(page);
  const midpoints: string[] = [];
  for (const grid of [true, false]) {
    if (!grid)
      await page.locator("#vp").evaluate((el) => {
        el.style.setProperty("--grid", "transparent");
        el.style.setProperty("--grid-major", "transparent");
      });
    for (const [i, opening] of [true, false].entries()) {
      await win.locator(".expand").click();
      await animation.evaluate((m) => m.seek());
      const box = await animation.evaluate((m) => m.box("win"));
      const shadow = await page.evaluate(
        () =>
          getComputedStyle(
            document.documentElement,
            "::view-transition-group(win)",
          ).boxShadow,
      );
      expect(shadow).toContain("5px 5px");
      expect(box.width).toBeGreaterThan(small.width);
      expect(box.height).toBeGreaterThan(small.height);
      expect(box.width).toBeLessThan(1280);
      expect(box.height).toBeLessThan(800);
      const mid = await shot(page);
      if (!grid) {
        const diff = await difference(page, midpoints[i], mid, box, false);
        expect(diff.outside).toBeGreaterThan(0);
        expect(diff.changed).toBe(0);
        await animation.evaluate((m) => m.finish());
        continue;
      }
      midpoints.push(mid);
      const end = (await win.boundingBox())!;
      expect(end.width).toBe(opening ? 1280 : small.width);
      await animation.evaluate((m) => m.seek(true));
      const last = await shot(page);
      await animation.evaluate((m) => m.finish());
      const after = await shot(page);
      const diff = await difference(page, last, after, end, true);
      expect(diff.count).toBe(5 * (end.width + end.height - 5));
      expect(
        diff.changed / diff.count,
        opening ? "Expand" : "Restore",
      ).toBeLessThanOrEqual(0.02);
    }
  }
});

test("R14.c the phone slides the full view over a stationary small window in both directions", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 390, "390 × 844 phone");
  const win = await openSheet(page);
  const small = (await win.boundingBox())!;
  const animation = await motion(page);
  for (const part of ["new", "old"]) {
    await win.locator(".expand").tap();
    await animation.evaluate((m) => m.seek());
    const still = await animation.evaluate((m) => m.box("win-small"));
    for (const key of ["x", "y", "width", "height"] as const)
      expect(Math.abs(still[key] - small[key]), key).toBeLessThanOrEqual(1);
    const big = await animation.evaluate((m) => m.box("win-big"));
    expect(big).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    const y = await page.evaluate((part) => {
      for (const a of document.getAnimations()) {
        for (const key of (a.effect as KeyframeEffect).getKeyframes()) {
          if (
            ["width", "height", "blockSize", "inlineSize", "scale"].some(
              (k) => k in key,
            )
          )
            throw new Error("Animated size: " + JSON.stringify(key));
          if (
            typeof key.transform === "string" &&
            /scale|matrix/.test(key.transform)
          ) {
            const m = new DOMMatrix(key.transform);
            if (m.a !== 1 || m.d !== 1)
              throw new Error("Animated scale: " + key.transform);
          }
        }
      }
      const css = getComputedStyle(
        document.documentElement,
        `::view-transition-${part}(win-big)`,
      );
      return new DOMMatrix(css.transform).m42;
    }, part);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(844);
    await animation.evaluate((m) => m.finish());
  }
});

test("R14.d the same live iframe loads once and retains its value", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window !== top) return;
    document.addEventListener("readystatechange", () => {
      if (document.readyState !== "interactive") return;
      const area = document.querySelector<HTMLElement>(
        '[data-win="castlesiege"] .demo-area',
      )!;
      delete area.dataset.app;
      area.dataset.live = "";
      const frame = document.createElement("iframe");
      frame.title = "Live notes";
      frame.srcdoc = '<input aria-label="Note">';
      let loads = 0;
      frame.addEventListener(
        "load",
        () => (area.dataset.loads = String(++loads)),
      );
      area.replaceChildren(frame);
    });
  });
  const win = await openSheet(page);
  const area = win.locator("[data-live]");
  await expect(area).toHaveAttribute("data-loads", "1");
  const input = page.frameLocator("iframe").locator("input");
  await input.evaluate((el: HTMLInputElement) => (el.value = "retained"));
  const original = await area.locator("iframe").elementHandle();
  for (const role of ["dialog", "region"]) {
    await win.locator(".expand").click();
    await expect(win).toHaveAttribute("role", role);
    await expect(win).not.toHaveClass(/\bresizing\b/);
    expect(
      await original!.evaluate(
        (el) => el.isConnected && el === document.querySelector("iframe"),
      ),
    ).toBe(true);
    await expect(input).toHaveValue("retained");
    await expect(area).toHaveAttribute("data-loads", "1");
  }
});

test("R14.e, R15.a a named modal traps Tab, blocks sheet input and restores by Escape and button", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const win = await openSheet(page);
  const button = win.locator(".expand");
  await win.focus();
  await page.keyboard.press("Alt+ArrowLeft");
  const before = await sheetState(page);
  for (const exit of ["Escape", "button"]) {
    await button.click();
    await frame(page);
    await fullView(page);
    await expect(
      page.getByRole("dialog", { name: "CastleSiege", exact: true }),
    ).toHaveAttribute("aria-modal", "true");
    await expect(win).toHaveAttribute("aria-labelledby", "castlesiege-title");
    await expect(button).toHaveAccessibleName("Restore CastleSiege");
    await expect(button).toBeFocused();
    expect(await win.evaluate((el) => !el.closest("[inert]"))).toBe(true);
    const peers = page.locator(
      '[data-win]:not([role="dialog"]), #card, .titleblock, #mini, .zoom button',
    );
    await expect(peers).toHaveCount(14);
    expect(
      await peers.evaluateAll((els) =>
        els.every((el) => el.closest("[inert]")),
      ),
    ).toBe(true);
    const link = win.locator("a");
    const start = win.locator(".app-state button");
    for (const key of ["Tab", "Shift+Tab"]) {
      const order =
        key === "Tab" ? [link, start, button] : [start, link, button];
      for (const stop of [...order, ...order]) {
        await page.keyboard.press(key);
        await expect(stop).toBeFocused();
      }
    }
    for (const key of ["ArrowRight", "+", "Alt+ArrowLeft", "Home"])
      await page.keyboard.press(key);
    await page.mouse.move(100, 15);
    await page.mouse.down();
    await page.mouse.move(180, 65);
    await expect(win).not.toHaveClass(/\bheld\b/);
    await page.mouse.up();
    await win.evaluate((el) => {
      for (const ctrlKey of [false, true])
        el.dispatchEvent(
          new WheelEvent("wheel", { bubbles: true, ctrlKey, deltaY: 60 }),
        );
    });
    await frame(page);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect((await sheetState(page)).camera).toBe(before.camera);
    if (exit === "Escape") await page.keyboard.press("Escape");
    else await button.click();
    await restored(page, before);
  }
});

test("R14.e Escape during the opening animation restores immediately", async ({
  page,
}) => {
  const win = await openSheet(page);
  const before = await sheetState(page);
  const animation = await motion(page);
  await win.locator(".expand").click();
  await animation.evaluate((m) => m.seek());
  await fullView(page);
  await page.keyboard.press("Escape");
  await restored(page, before);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("R14.f Restore stays inside the visible view after rotation", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 390, "390 × 844 phone");
  const win = await openSheet(page);
  await win.locator(".expand").tap();
  const restore = win.getByRole("button", { name: "Restore CastleSiege" });
  await expect(restore).toBeFocused();
  await expect(win).not.toHaveClass(/\bresizing\b/);
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await frame(page);
    await frame(page);
    expect(
      await restore.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          v = visualViewport!;
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.left >= v.offsetLeft &&
          r.top >= v.offsetTop &&
          r.right <= v.offsetLeft + v.width &&
          r.bottom <= v.offsetTop + v.height
        );
      }),
    ).toBe(true);
  }
  await restore.tap();
  await expect(win).toHaveAttribute("role", "region");
});

test("R12, R14.e Escape after rotation restores the landscape start view", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 390, "390 × 844 phone");
  const win = await openSheet(page);
  await win.locator(".expand").tap();
  await expect(win).toHaveAttribute("role", "dialog");
  await expect(win).not.toHaveClass(/\bresizing\b/);
  await page.setViewportSize({ width: 844, height: 390 });
  await frame(page);
  await frame(page);
  await page.keyboard.press("Escape");
  await expect(win).toHaveAttribute("role", "region");
  await expect(win).not.toHaveClass(/\bresizing\b/);
  const rotated = await sheetState(page);
  await openSheet(page);
  expect(rotated.camera).toBe((await sheetState(page)).camera);
});

test("R14.e Restore reveals a moved window after the start camera resizes", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "1280 × 800 desktop");
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const win = await openSheet(page);
  const start = await sheetState(page);
  // R2-3: release before the first edge-scroll frame, below the desktop panel.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.mouse.move(start.x + 540, start.y + 16);
  await page.mouse.down();
  await page.mouse.move(start.x + 540 - 680, 520);
  await page.mouse.up();
  await page.clock.resume();
  const moved = await sheetState(page);
  expect(moved.x - start.x).toBeCloseTo(-680, 1);
  expect(moved.camera).toBe(start.camera);
  const button = win.locator(".expand");
  await button.click();
  await expect(win).toHaveAttribute("role", "dialog");
  await page.setViewportSize({ width: 390, height: 844 });
  // The test clock can run frames before the native resize reaches the sheet.
  await expect(win).toHaveCSS("width", "390px");
  expect((await sheetState(page)).camera).not.toBe(start.camera);
  await page.keyboard.press("Escape");
  await expect(win).toHaveAttribute("role", "region");
  await expect(button).toBeFocused();
  await expect(button).toBeInViewport({ ratio: 1 });
});

test("R14.g no View Transitions or CloseWatcher gives instant Expand and keyboard Restore", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "startViewTransition", {
      value: undefined,
    });
    Object.defineProperty(window, "CloseWatcher", { value: undefined });
  });
  const win = await openSheet(page);
  const before = await sheetState(page);
  await win.locator(".expand").click();
  await frame(page);
  await fullView(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.keyboard.press("Escape");
  await restored(page, before);
});

test("R14.g no popover support hides every Expand control", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(HTMLElement.prototype, "showPopover", {
      value: undefined,
    }),
  );
  await openSheet(page);
  await expect(page.locator(".bar .home:visible")).toHaveCount(9);
  await expect(page.locator(".bar .expand:visible")).toHaveCount(0);
});

test("R15.b reduced motion ends either transition by the next frame", async ({
  page,
}) => {
  const win = await openSheet(page);
  const before = await sheetState(page);
  const animation = await motion(page);
  for (const open of [true, false]) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await win.locator(".expand").click();
    await animation.evaluate((m) => m.seek());
    // R15.b counts from the page's media change, not from the CDP command.
    await page.evaluate(() => {
      const w = window as unknown as { reduced: Promise<void> };
      w.reduced = new Promise((resolve) =>
        matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
          "change",
          () => resolve(),
          { once: true },
        ),
      );
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(
      await page.evaluate(async (selector) => {
        await (window as unknown as { reduced: Promise<void> }).reduced;
        await new Promise(requestAnimationFrame);
        return {
          open: document.querySelector(selector)!.matches(":popover-open"),
          animations: document.getAnimations().length,
        };
      }, castle),
    ).toEqual({ open, animations: 0 });
    if (open) await fullView(page);
    else await restored(page, before);
  }
});

test("018 T7 Restore keeps the window box before the close event, and a reopen in that gap stays open", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const win = await openSheet(page);
  const before = await sheetState(page);
  const button = win.locator(".expand");
  await button.click();
  await expect(win).toHaveAttribute("role", "dialog");
  const gap = await win.evaluate((el) => {
    const button = el.querySelector<HTMLElement>(".expand")!;
    button.click();
    const { x, y, width, height } = el.getBoundingClientRect();
    const closed = {
      popover: el.hasAttribute("popover"),
      open: el.matches(":popover-open"),
      focused: document.activeElement === button,
      box: { x, y, width, height },
    };
    const reopened = new Promise<void>((resolve) =>
      el.addEventListener("toggle", () => resolve(), { once: true }),
    );
    button.click();
    return reopened.then(() => closed);
  });
  const { x, y, width, height } = before;
  expect(gap).toEqual({
    popover: true,
    open: false,
    focused: true,
    box: { x, y, width, height },
  });
  await frame(page);
  await expect(win).toHaveAttribute("role", "dialog");
  expect(await win.evaluate((el) => el.matches(":popover-open"))).toBe(true);
  await button.click();
  await restored(page, before);
});

test("018 R5 a 40 px mouse move inside an expanded demo button does not press it", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse rule");
  await page.goto("/");
  await page.locator('button[data-go="pentimento"]').first().click();
  const win = page.locator('[data-win="pentimento"]');
  await expect(win.locator(".demo-ready")).toBeVisible();
  await win.locator(".expand").click();
  await expect(win).toHaveAttribute("role", "dialog");
  await expect(win).not.toHaveClass(/\bresizing\b/);
  const run = win.getByRole("button", { name: "Run the agent" });
  const log = win.locator(".cmd");
  await run.scrollIntoViewIfNeeded();
  const box = (await run.boundingBox())!;
  const y = box.y + box.height / 2;
  expect(box.width).toBeGreaterThan(70);
  await page.mouse.move(box.x + 15, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 55, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(700); // One 550 ms sketch line would show by now.
  await expect(log).not.toContainText("detect-text");
  await run.click();
  await expect(log).toContainText("detect-text");
});
