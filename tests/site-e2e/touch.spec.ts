import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

const castle = '[data-win="castlesiege"]';
const near = (a: number, b: number) =>
  expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(2);

async function camera(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return { x: m.e, y: m.f, z: m.a };
  });
}

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return [
    Math.round(box.x + box.width / 2),
    Math.round(box.y + box.height / 2),
  ];
}

async function touches(page: Page) {
  const session = await page.context().newCDPSession(page);
  return async (
    type: "touchStart" | "touchMove" | "touchCancel" | "touchEnd",
    ...points: number[][]
  ) => {
    // T5: Chrome can drop the next tap after a fast release.
    if (!points.length) await page.waitForTimeout(200);
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
    // Chrome delivers moves at the start of the next frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
  };
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, "Touch profiles");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    if (window !== top) return;
    // The parser has finished at interactive, before the module script runs.
    document.addEventListener("readystatechange", () => {
      if (document.readyState !== "interactive") return;
      const area = document.querySelector<HTMLElement>(
        '[data-win="castlesiege"] .demo-area',
      )!;
      delete area.dataset.app;
      area.dataset.live = "";
      const frame = document.createElement("iframe");
      frame.title = "Pointer counter";
      frame.style.cssText = "display:block;width:100%;height:100%;border:0";
      frame.srcdoc = `<style>html{touch-action:none}</style>
        <body data-events="0" data-down="0"><script>
          const counts = document.body.dataset;
          // 019 R11: the frame reports an unused Escape itself.
          addEventListener("keydown", e => {
            if (e.key === "Escape") parent.postMessage({ type: "leave" }, parent.location.origin);
          });
          for (const type of ["pointerdown","pointermove","pointerup","pointercancel"])
            addEventListener(type, () => {
              counts.events++;
              if (type === "pointerdown") counts.down++;
            });
        </script></body>`;
      area.replaceChildren(frame);
      const second = document.querySelector<HTMLElement>(
        '[data-win="castlewars"] .demo-area',
      )!;
      second.dataset.live = "";
      second.replaceChildren(document.createElement("canvas"));
    });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.frameLocator("iframe").locator("body")).toHaveAttribute(
    "data-events",
    "0",
  );
});

test("R13.a a 100 px move on the cover pans the sheet and misses the iframe", async ({
  page,
}) => {
  const frame = page.locator("iframe");
  await expect(frame).toHaveCSS("pointer-events", "none");
  const [x, y] = await center(frame);
  const start = await camera(page);
  const touch = await touches(page);
  await touch("touchStart", [x, y]);
  for (const dx of [10, 50, 100]) await touch("touchMove", [x + dx, y]);
  await touch("touchEnd");
  const end = await camera(page);
  near(end.x, start.x + 100);
  near(end.y, start.y);
  expect(end.z).toBe(start.z);
  await expect(page.frameLocator("iframe").locator("body")).toHaveAttribute(
    "data-events",
    "0",
  );
  await expect(frame).toHaveCSS("pointer-events", "none");
});

test("R13.b the first tap fits the width and the next tap reaches the app", async ({
  page,
}) => {
  const win = page.locator(castle);
  const cover = win.getByRole("button", { name: "Tap to use" });
  const body = page.frameLocator("iframe").locator("body");
  await cover.tap();
  const fitted = await camera(page);
  const box = (await win.boundingBox())!;
  near(box.x, 0);
  near(box.width, page.viewportSize()!.width);
  await expect(cover).toBeHidden();
  await expect(body).toHaveAttribute("data-events", "0");
  const [x, y] = await center(page.locator("iframe"));
  await page.touchscreen.tap(x, y);
  await expect(body).toHaveAttribute("data-down", "1");
  expect(await camera(page)).toEqual(fitted);
  await page.keyboard.press("Escape");
  await expect(cover).toBeVisible();
});

test("R13.b only one window takes touches, even on a wide touch screen", async ({
  page,
}) => {
  await page.locator(castle + " .cover").tap();
  await expect(page.locator("iframe")).toHaveCSS("pointer-events", "auto");
  await page.setViewportSize({ width: 900, height: 800 });
  await page.locator('[data-go="castlewars"]').tap();
  const second = page.locator('[data-win="castlewars"]');
  await second.locator(".cover").tap();
  const fitted = await camera(page);
  expect(fitted.z).toBe(1);
  await expect(page.locator("iframe")).toHaveCSS("pointer-events", "none");
  await expect(page.locator(castle + " .cover")).toBeVisible();
  await expect(second.locator(".cover")).toBeHidden();
  const [x, y] = await center(second.locator("canvas"));
  const touch = await touches(page);
  await touch("touchStart", [x, y]);
  await touch("touchMove", [x + 60, y]);
  await touch("touchEnd");
  expect(await camera(page)).toEqual(fitted);
});

test("R13 rule 3 a second finger on an active canvas cannot pinch a paper pan", async ({
  page,
}) => {
  await page.locator(".railtoggle").tap();
  await page.locator('[data-go="castlewars"]').tap();
  const win = page.locator('[data-win="castlewars"]');
  await win.locator(".cover").tap();
  await expect(win.locator(".cover")).toBeHidden();
  const start = await camera(page);
  const touch = await touches(page);
  await touch("touchStart", [100, 8]);
  await touch("touchMove", [130, 8]);
  const pan = await camera(page);
  near(pan.x, start.x + 30);
  const canvas = win.locator("canvas");
  const [x, y] = await center(canvas);
  const events = await canvas.evaluateHandle((el) => {
    const seen = { down: false, move: false };
    el.addEventListener("pointerdown", () => (seen.down = true));
    el.addEventListener("pointermove", () => (seen.move = true));
    return seen;
  });
  await touch("touchStart", [130, 8], [x, y]);
  await touch("touchMove", [130, 8], [x, y + 30]);
  expect((await camera(page)).z).toBe(pan.z);
  await touch("touchEnd");
  expect(await events.jsonValue()).toEqual({ down: true, move: true });
  expect((await camera(page)).z).toBe(pan.z);
});

test("R13.c paper, Escape and Done each restore the cover", async ({
  page,
}) => {
  const win = page.locator(castle);
  const done = win.locator(".bar").getByRole("button", { name: "Done" });
  for (const action of ["paper", "Escape", "Done"]) {
    await win.locator(".cover").tap();
    await expect(done).toBeVisible();
    if (action === "paper") await page.touchscreen.tap(100, 8);
    else if (action === "Escape") await page.keyboard.press("Escape");
    else await done.tap();
    await expect(done).toBeHidden();
    await expect(win.locator(".cover")).toBeVisible();
    await expect(win.locator("iframe")).toHaveCSS("pointer-events", "none");
  }
});

test("R13.d the first tap works on Home and a link, but a 30 px move only pans", async ({
  page,
}) => {
  const win = page.locator(castle);
  const link = win.locator("a").first();
  const clicks = await link.evaluateHandle((el) => {
    const count = { links: 0 };
    el.addEventListener("click", (e) => {
      e.preventDefault();
      count.links++;
    });
    return count;
  });
  await win.focus();
  const home = (await win.boundingBox())!.x;
  await page.keyboard.press("Alt+ArrowLeft");
  await camera(page);
  expect((await win.boundingBox())!.x).toBeLessThan(home - 10);
  await win.locator(".home").tap();
  await camera(page);
  near((await win.boundingBox())!.x, home);
  await link.tap();
  expect((await clicks.jsonValue()).links).toBe(1);
  const [x, y] = await center(link);
  const start = await camera(page);
  const touch = await touches(page);
  await touch("touchStart", [x, y]);
  for (const dx of [10, 20, 30]) await touch("touchMove", [x - dx, y]);
  await touch("touchEnd");
  near((await camera(page)).x, start.x - 30);
  expect((await clicks.jsonValue()).links).toBe(1);
  await expect(win.locator(".cover")).toBeVisible();
});

for (const gesture of ["pan", "pinch", "drag"]) {
  test(`R13.e, R13.f ${gesture} releases the iframe and the next finger after cancel`, async ({
    page,
  }) => {
    const win = page.locator(castle);
    const frame = win.locator("iframe");
    await win.locator(".cover").tap();
    await expect(frame).toHaveCSS("pointer-events", "auto");
    const start = await camera(page);
    const bar = win.locator(".bar");
    const text = win.locator(".blurb");
    const drag = gesture === "drag";
    const [, y] = await center(drag ? bar : text);
    const movedY = drag ? y + 80 : y;
    const touch = await touches(page);
    await touch("touchStart", [100, y]);
    await touch("touchMove", [120, movedY]);
    const pan = await camera(page);
    if (!drag) near(pan.x, start.x + 20);
    if (gesture !== "pan") {
      await touch("touchStart", [120, movedY], [220, movedY]);
      if (drag) {
        await touch("touchMove", [160, movedY], [300, movedY]);
        expect((await camera(page)).z).toBe(start.z);
        near((await win.boundingBox())!.x, 60);
      } else {
        await touch("touchMove", [100, y], [300, y]);
        const pinch = await camera(page);
        expect(pinch.z).toBeCloseTo(2 * pan.z, 4);
        near(pinch.x + 2 * (170 - pan.x), 200);
        near(pinch.y + 2 * (y - pan.y), y);
      }
    }
    await expect(frame).toHaveCSS("pointer-events", "none");
    await touch("touchCancel");
    await expect(frame).toHaveCSS("pointer-events", "auto");
    await expect(win).not.toHaveClass(/\bheld\b/);
    const canceled = await camera(page);
    const [, nextY] = await center(text);
    await touch("touchStart", [140, nextY]);
    await touch("touchMove", [180, nextY]);
    await touch("touchEnd");
    const end = await camera(page);
    near(end.x, canceled.x + 40);
    expect(end.z).toBe(canceled.z);
    await expect(frame).toHaveCSS("pointer-events", "auto");
  });
}
