import type { FrameLocator, Locator, Page } from "@playwright/test";
import type { Search, Reply } from "../../site/apps/castlesiege/bot-worker";
import type { Action } from "../../site/apps/castlesiege/engine/index";
import { newSave, serialize } from "../../site/apps/castlesiege/session";
import { expect } from "../e2e/helpers";

export const apps = ["castlesiege", "paint", "music", "notes"] as const;
export type AppId = (typeof apps)[number];
export const win = (page: Page, id: AppId) =>
  page.locator(`[data-win="${id}"]`);

export async function sheet(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
}

export async function startButton(region: Locator) {
  const button = region.locator(".app-state button");
  await button.focus();
  await expect(button).toBeInViewport({ ratio: 0.99 });
  return button;
}

export async function ready(region: Locator) {
  const frame = region.locator("iframe");
  const app = frame.contentFrame();
  await expect(frame).toBeFocused();
  await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
  await expect(app.locator("[data-app-focus]")).toBeFocused();
  await app.locator("html").evaluate(() => document.fonts.ready);
  return app;
}

export async function startApp(region: Locator) {
  await (await startButton(region)).press("Enter");
  return ready(region);
}

// quick-tools-notes.spec.ts R9, quick-tools-music.spec.ts R6.a, host-input.spec.ts R18.a Paint, castlesiege-sheet.spec.ts R6.a.
export async function edit(app: FrameLocator, id: AppId) {
  switch (id) {
    case "notes": {
      const text = app.locator("textarea");
      await text.fill("keep this draft");
      return () => expect(text).toHaveValue("keep this draft");
    }
    case "music": {
      const note = app.locator('.trk-row[data-r="0"] [data-c="0"] .n');
      await expect(note).toHaveText("---");
      await app.getByRole("grid").press("z");
      return () => expect(note).toHaveText("C-4");
    }
    case "paint": {
      const pixels = () =>
        app
          .locator(".paint-canvas")
          .evaluate((c: HTMLCanvasElement) => c.toDataURL());
      const blank = await pixels();
      // Use screen coordinates even when the sheet scales the iframe.
      const frame = app.owner();
      const b = (await frame.boundingBox())!;
      await frame.page().mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      const drawn = await pixels();
      expect(drawn).not.toBe(blank);
      return async () => expect(await pixels()).toBe(drawn);
    }
    case "castlesiege": {
      await app.locator('[data-cell="4,2"]').press("Enter");
      await app.locator('[data-cell="4,3"].t-move').press("Enter");
      const moves = app.locator(".cs-moves li");
      await expect(moves).toHaveCount(2);
      const played = await moves.allTextContents();
      return () => expect(moves).toHaveText(played);
    }
  }
}

// castlesiege-sheet.spec.ts R7.a, R9.a. White's Sword on e8 can take the King on d9.
export const endgame = [
  { piece: "white:sword:1", to: { x: 4, y: 4 } },
  { piece: "black:sword:1", to: { x: 4, y: 7 } },
  { piece: "white:sword:1", to: { x: 4, y: 6 } },
  { piece: "black:sword:0", to: { x: 2, y: 7 } },
  { piece: "white:sword:1", to: { x: 4, y: 7 } },
  { piece: "black:hammer:1", to: { x: 3, y: 5 } },
];
export const hot = (actions: Action[]) =>
  serialize({ ...newSave({ mode: "hotseat" }), actions });

// A resting pointer can already have marked a row. Stop on the label.
export async function markItem(popup: Locator, label: string) {
  await expect(popup).toBeFocused();
  const active = popup.locator(".active .menu-label");
  await expect(async () => {
    await popup.press("ArrowDown");
    await expect(active).toHaveText(label, { timeout: 50 });
  }).toPass({ intervals: [0], timeout: 5000 });
}

export async function chooseKey(popup: Locator, label: string) {
  await markItem(popup, label);
  await popup.press("Enter");
}

export async function keyMenu(
  app: Page | FrameLocator,
  head: string,
  name: string,
) {
  await app.getByRole("button", { name: head, exact: true }).press("ArrowDown");
  await chooseKey(app.getByRole("menu"), name);
}

// Observe the real Worker. Hold a reply at the message boundary or let it enter the page's 300 ms delay.
interface Turn {
  search: Search;
  result?: Reply;
  stopped: boolean;
  release(): void;
}
declare global {
  interface Window {
    turns: Turn[];
  }
}

export async function watchWorker(page: Page, hold: boolean) {
  await page.addInitScript((hold) => {
    window.turns = [];
    window.Worker = class extends Worker {
      private turn?: Turn;
      constructor(url: URL | string, options?: WorkerOptions) {
        super(url, options);
        // Register before the game's onmessage. Worker events do not bubble.
        this.addEventListener("message", (event) => {
          if (!this.turn || !event.isTrusted) return;
          this.turn.result = event.data;
          if (hold) event.stopImmediatePropagation();
        });
      }
      postMessage(search: Search) {
        if (location.pathname !== "/apps/castlesiege/")
          return super.postMessage(search);
        const turn: Turn = (this.turn = {
          search,
          stopped: false,
          release: () => {
            this.dispatchEvent(
              new MessageEvent("message", { data: turn.result }),
            );
          },
        });
        window.turns.push(turn);
        super.postMessage(search);
      }
      terminate() {
        if (this.turn) this.turn.stopped = true;
        super.terminate();
      }
    };
  }, hold);
}

export async function camera(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return { x: m.e, y: m.f, z: m.a };
  });
}

// touch.spec.ts R13.a–c and apps-input.spec.ts R9.a.
export async function swipeCover(
  page: Page,
  cover: Locator,
  browserName: string,
) {
  const before = await camera(page);
  const b = (await cover.boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    // Model a move that stops before release. Chromium suppresses a tap after a fling.
    const end = Date.now() / 1000;
    for (const dx of [0, 20, 60, 100]) {
      await session.send("Input.dispatchTouchEvent", {
        type: dx ? "touchMove" : "touchStart",
        touchPoints: [{ x: x + dx, y }],
        timestamp: end - 0.6 + dx * 0.004,
      });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 100, y, { steps: 5 });
    await page.mouse.up();
  }
  const after = await camera(page);
  expect(after.x - before.x).toBeCloseTo(100, 0);
  expect(after.y).toBeCloseTo(before.y, 1);
  expect(after.z).toBe(before.z);
}
