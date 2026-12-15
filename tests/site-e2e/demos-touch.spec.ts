import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import {
  demoButtons,
  type DemoId,
  hideDemo,
  holdDemoScripts,
  openDemo,
  openSheetWithClock,
} from "./demo-steps";

async function center(button: Locator) {
  const box = (await button.boundingBox())!;
  return {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + box.height / 2),
  };
}

async function position(win: Locator) {
  return win.evaluate((el: HTMLElement) => {
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return {
      camera: { x: m.e, y: m.f, z: m.a },
      translate: el.style.translate,
    };
  });
}

async function prepare(win: Locator, id: DemoId) {
  if (id === "insider") {
    // Finish the chart on its virtual clock so Replay has an observable effect.
    await win.page().clock.runFor(3200);
    await expect(win.locator(".ins-t")).toHaveText("t = 159h of 160h");
  }
  const button = win.locator(demoButtons[id]);
  await expect(button).toBeInViewport({ ratio: 0.99 });
  return button;
}

async function checkAction(win: Locator, id: DemoId, acted: boolean) {
  switch (id) {
    case "castlewars":
      await expect(win.locator(".cw-info")).toHaveText(acted ? "walk" : "idle");
      break;
    case "pentimento":
      await win.page().clock.runFor(550);
      await expect(win.locator(".cmd")).toHaveText(
        acted ? /detect-text/ : /^agent> [^\n]+$/,
      );
      break;
    case "instacad":
      if (acted)
        await expect(win.getByRole("status")).toHaveText("Playing", {
          timeout: 15000,
        });
      else await expect(win.locator("video[src], video source")).toHaveCount(0);
      break;
    case "crawler":
      await expect(win.locator(".cr-pause")).toHaveAccessibleName(
        acted ? "Resume" : "Pause",
      );
      break;
    case "insider":
      await expect(win.locator(".ins-t")).toHaveText(
        `t = ${acted ? 0 : 159}h of 160h`,
      );
      break;
  }
}

async function watch(button: Locator) {
  return button.evaluateHandle((el) => {
    const events: string[] = [];
    for (const type of ["pointerdown", "pointercancel", "click"])
      el.addEventListener(type, () => events.push(type));
    return events;
  });
}

async function released(page: Page) {
  await expect(page.locator("#vp")).not.toHaveClass(/\bpanning\b/);
  await expect(
    page.locator("[data-win].held, [data-win] button:active"),
  ).toHaveCount(0);
}

for (const id of Object.keys(demoButtons) as DemoId[]) {
  const bar = id === "crawler" || id === "insider";
  test.describe(`018 R5 ${id} on touch`, () => {
    test.skip(
      ({ isMobile, viewport }) =>
        !isMobile || viewport?.width !== 390 || viewport.height !== 844,
      "390 × 844 touch profile",
    );

    // tests/e2e/compact-demos.spec.ts:277,292. The sheet now handles every contact.
    test("R5.a,b cancel releases the button and the next tap acts once without a cover", async ({
      page,
    }) => {
      const win = await openDemo(page, id);
      await expect(win).not.toHaveAttribute("data-live");
      await expect(win.locator("[data-live], .cover, .done")).toHaveCount(0);
      const button = await prepare(win, id);
      const events = await watch(button);
      const session = await page.context().newCDPSession(page);
      const before = await position(win);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [await center(button)],
      });
      await expect(page.locator("#vp")).toHaveClass(/\bpanning\b/);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchCancel",
        touchPoints: [],
      });
      await released(page);
      expect(await events.jsonValue()).toEqual([
        "pointerdown",
        "pointercancel",
      ]);
      await checkAction(win, id, false);
      await button.tap();
      await checkAction(win, id, true);
      expect(await events.jsonValue()).toEqual([
        "pointerdown",
        "pointercancel",
        "pointerdown",
        "click",
      ]);
      expect(await position(win)).toEqual(before);
    });

    test(`R5.a 40 px ${bar ? "drags the window" : "pans the sheet"} without activation`, async ({
      page,
    }) => {
      const win = await openDemo(page, id);
      const button = await prepare(win, id);
      const events = await watch(button);
      const session = await page.context().newCDPSession(page);
      const before = await position(win);
      const start = (await win.boundingBox())!;
      const { x, y } = await center(button);
      const dx = bar ? -40 : 40;
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      const contact = await button.evaluateHandle((el) => ({
        moved: new Promise<void>((resolve) =>
          el.addEventListener("pointermove", () => resolve(), { once: true }),
        ),
      }));
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + dx, y }],
      });
      await contact.evaluate((c) => c.moved);
      if (bar) await expect(win).toHaveClass(/\bheld\b/);
      // Measure while still down. A fast release can start a glide.
      await page.clock.runFor(16);
      const after = await position(win);
      expect((await win.boundingBox())!.x).toBeCloseTo(start.x + dx, 0);
      if (bar) {
        expect(after.translate).not.toBe(before.translate);
        expect(after.camera).toEqual(before.camera);
      } else {
        expect(after.camera.x).toBeCloseTo(before.camera.x + dx, 0);
        expect(after.translate).toBe(before.translate);
      }
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await released(page);
      expect(await events.jsonValue()).toEqual(["pointerdown"]);
      await checkAction(win, id, false);
    });
  });

  // tests/e2e/insider.spec.ts:691 and crawler.spec.ts:433.
  if (bar)
    test(`018 R5.a a 40 px mouse move on ${id} leaves the demo, window and camera alone`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "Mouse profile");
      const win = await openDemo(page, id);
      const button = await prepare(win, id);
      const events = await watch(button);
      const before = await position(win);
      const { x, y } = await center(button);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 40, y, { steps: 4 });
      await page.clock.runFor(16);
      await expect(win).not.toHaveClass(/\bheld\b/);
      await page.mouse.up();
      await page.clock.runFor(16);
      await released(page);
      expect(await events.jsonValue()).toEqual(["pointerdown"]);
      expect(await position(win)).toEqual(before);
      await checkAction(win, id, false);
    });

  // tests/e2e/castlewars.spec.ts:790, pentimento.spec.ts:155, instacad.spec.ts:179,
  // crawler.spec.ts:433 and insider.spec.ts:666. Hold the real entry through focus.
  test(`018 R9.a Tab enters ${id} while loading, reveals the ready control and Enter acts`, async ({
    page,
    browserName,
  }) => {
    const { pending, release } = await holdDemoScripts(page, [id]);
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document
          .getElementById("vp")!
          .dispatchEvent(new WheelEvent("wheel", { deltaX: -3000 }));
      });
    });
    await openSheetWithClock(page);
    const win = page.locator(`[data-win="${id}"]`);
    await expect(win).not.toBeInViewport();
    await expect(win.locator(".demo-state, .demo-body")).toHaveCount(0);
    const previous = win.locator("xpath=preceding-sibling::section[1]");
    // Focus loads the preceding demo. Let it add its last Tab stop before choosing it.
    await previous.focus();
    if (id !== "castlewars")
      await expect(previous.locator(".demo-ready")).toBeAttached();
    const stops =
      browserName === "webkit"
        ? "button, [tabindex='0']"
        : "button, [tabindex='0'], a";
    await previous.locator(`:is(${stops}):visible`).last().focus();
    async function tab(target: Locator) {
      await page.keyboard.press("Tab");
      await page.clock.runFor(16);
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport({ ratio: 0.99 });
    }
    // WebKit skips links on Tab. Pause and Replay precede Home (T1 lead review).
    const links =
      browserName === "webkit" ? [] : await win.locator(".meta a").all();
    const controls = [win.locator(".home"), win.locator(".expand"), ...links];
    try {
      expect(pending.size).toBe(0);
      await tab(win);
      await expect.poll(() => pending.has(id)).toBe(true);
      await expect(win.locator(".demo-state")).toHaveText("Loading…");
      if (!bar) for (const target of controls) await tab(target);
    } finally {
      release();
    }
    await expect(win.locator(".demo-ready")).toBeAttached();
    await expect(bar ? win : controls.at(-1)!).toBeFocused();
    const button = await prepare(win, id);
    // Idle is first and already selected. Make its activation observable.
    if (id === "castlewars") {
      await button.evaluate((el: HTMLElement) => el.click());
      await checkAction(win, id, true);
    }
    await hideDemo(win, "pan", true);
    if (id === "pentimento") {
      await tab(win.locator(".cmd"));
      await hideDemo(win, "pan", true);
    }
    const first =
      id === "castlewars" ? win.locator('[data-anim="idle"]') : button;
    await tab(first);
    expect(
      await first.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        );
      }),
      "The focused demo button is uncovered",
    ).toBe(true);
    await page.keyboard.press("Enter");
    await expect(first).toBeFocused();
    if (id === "castlewars") {
      await expect(first).toHaveAttribute("aria-pressed", "true");
      await expect(win.locator(".cw-info")).toHaveText("idle");
    } else await checkAction(win, id, true);
    if (bar) for (const target of controls) await tab(target);
  });
}
