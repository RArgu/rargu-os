// 017 Go/no-go 1: npm run site:preview, then node scripts/measure-phone.ts [--dry].
// USB: adb forward tcp:9222 localabstract:chrome_devtools_remote
//      adb reverse tcp:4174 tcp:4174
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import type { CDPSession, Page } from "@playwright/test";
import { is60Hz, misses, runSummary, transitionMode } from "./measure.ts";

const cli =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const { values } = parseArgs({
  args: cli ? process.argv.slice(2) : [],
  options: {
    dry: { type: "boolean" },
    url: { type: "string", default: "http://localhost:4174" },
    cdp: { type: "string", default: "http://127.0.0.1:9222" },
    "drag-selector": { type: "string", default: ".bar .t" },
  },
});
const base = new URL(values.url);
if (
  !["http:", "https:"].includes(base.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
)
  throw new Error("--url must point to a localhost preview");

const actions = [
  "window drag",
  "edge drag",
  "paper pan",
  "still pan",
  "pinch",
  "Expand",
  "Restore",
] as const;
type Action = (typeof actions)[number];
type Point = { x: number; y: number; id: number };
const castle = '[data-win="castlesiege"]';

async function ready(page: Page) {
  await page.goto(base.href, { waitUntil: "networkidle" });
  await page.evaluate(async (selector) => {
    if (!document.documentElement.classList.contains("sheet"))
      throw new Error("The sheet did not start");
    await document.fonts.ready;
    await document.querySelector<HTMLImageElement>(selector + " img")!.decode();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  }, castle);
}

async function refreshInterval(page: Page) {
  return page.evaluate(async () => {
    const intervals = [];
    let last = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < 31; i++) {
      const next = await new Promise<number>(requestAnimationFrame);
      intervals.push(next - last);
      last = next;
    }
    return intervals.sort((a, b) => a - b)[15];
  });
}

function state(page: Page) {
  return page.evaluate((selector) => {
    const win = document.querySelector(selector)!;
    const m = new DOMMatrix(document.getElementById("world")!.style.transform);
    return {
      x: m.e,
      y: m.f,
      zoom: m.a,
      position: getComputedStyle(win).translate,
      open: win.matches(":popover-open"),
      resizing: win.classList.contains("resizing"),
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      viewTransitions: typeof document.startViewTransition === "function",
    };
  }, castle);
}

function pathFor(page: Page, action: Action) {
  return page.evaluate(
    ({ castle, action, dragSelector }) => {
      const win = document.querySelector(castle)!;
      const drag = action === "window drag" || action === "edge drag";
      const tap = action === "Expand" || action === "Restore";
      const selector = drag ? dragSelector : tap ? ".expand" : "img";
      const target = win.querySelector(selector);
      if (!target) throw new Error("Missing target: " + selector);
      const box = target.getBoundingClientRect();
      const paper = action === "paper pan";
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(
        paper
          ? win.getBoundingClientRect().bottom + 32
          : box.y + box.height / 2,
      );
      const hit = document.elementFromPoint(x, y);
      if (paper ? !hit?.matches("#vp, #world") : !target.contains(hit))
        throw new Error("Start point misses " + (paper ? "paper" : selector));
      if (tap) return [[{ x, y, id: 0 }]];

      const dx =
        action === "edge drag" ? innerWidth - 26 - x : drag ? 90 : -120;
      const dy = drag ? 120 : -120;
      return Array.from({ length: 49 }, (_, i) => {
        const t = i / 48;
        if (action === "pinch") {
          const radius = 50 + t * 80;
          return [
            { x: x - radius, y, id: 0 },
            { x: x + radius, y, id: 1 },
          ];
        }
        return [{ x: x + dx * t, y: y + dy * t, id: 0 }];
      });
    },
    { castle, action, dragSelector: values["drag-selector"] },
  );
}

async function play(page: Page, session: CDPSession, path: Point[][]) {
  async function touch(
    type: "touchStart" | "touchMove" | "touchEnd",
    touchPoints: Point[],
  ) {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    // T5: Chrome delivers a move at the start of the next frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await touch("touchStart", path[0]);
  for (let i = 1; i < path.length; i++) await touch("touchMove", path[i]);
  // T5: a fast release can suppress the next tap. Keep the edge held, too.
  if (path.length > 1) await page.waitForTimeout(200);
  await touch("touchEnd", []);
}

export async function record(page: Page, session: CDPSession, path: Point[][]) {
  const stop = await page.evaluateHandle(async (tap) => {
    const transitions = { started: 0, finished: 0 };
    const start = document.startViewTransition;
    if (tap && typeof start === "function") {
      document.startViewTransition = (update) => {
        const transition = start.call(document, update);
        transitions.started++;
        // R14: a skipped capture can fulfill finished but reject ready.
        Promise.all([transition.ready, transition.finished]).then(
          () => transitions.finished++,
          () => {},
        );
        return transition;
      };
    }
    const frames = [await new Promise<number>(requestAnimationFrame)];
    let press = -1;
    const down = (e: PointerEvent) => {
      press = e.timeStamp;
    };
    window.addEventListener("pointerdown", down, { once: true, capture: true });
    const tick = (time: number) => {
      frames.push(time);
      frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      cancelAnimationFrame(frame);
      if (tap && typeof start === "function")
        document.startViewTransition = start;
      return { press, frames, transitions };
    };
  }, path.length === 1);
  let sample;
  try {
    await play(page, session, path);
    // R14: include the 240 ms slide and its final paint.
    if (path.length === 1) await page.waitForTimeout(600);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  } finally {
    sample = await stop.evaluate((finish) => finish());
  }
  return sample;
}

type State = Awaited<ReturnType<typeof state>>;
function failure(action: Action, before: State, after: State) {
  switch (action) {
    case "window drag":
    case "edge drag":
      if (before.position === after.position) return "window did not move";
      if (action === "edge drag" && after.x >= before.x)
        return "no edge scroll";
      if (
        action === "window drag" &&
        (after.x !== before.x || after.y !== before.y)
      )
        return "ordinary drag moved the camera";
      break;
    case "paper pan":
    case "still pan":
      if (after.x === before.x && after.y === before.y)
        return "camera did not move";
      break;
    case "pinch":
      if (after.zoom <= before.zoom) return "zoom did not increase";
      break;
    case "Expand":
    case "Restore":
      if (
        before.open === after.open ||
        after.open !== (action === "Expand") ||
        after.resizing
      )
        return "popover did not finish " + action;
  }
}

async function measure(page: Page) {
  await page.route(
    (url) => url.origin !== base.origin,
    (route) => route.abort(),
  );
  const session = await page.context().newCDPSession(page);
  await ready(page);
  const idle = await refreshInterval(page);
  console.log(
    `${values.dry ? "Dry" : "Phone"} idle refresh interval: ${idle.toFixed(2)} ms`,
  );
  if (!is60Hz(idle)) throw new Error("Expected 60 Hz (16.7 ms ± 10%)");
  const runs = [];
  for (let run = 1; run <= 3; run++) {
    for (const action of actions) {
      const label = `${action} ${run}/3`;
      try {
        if (action !== "Restore" && !(run === 1 && action === "window drag"))
          await ready(page);
        if (action === "window drag" || action === "edge drag") {
          // R9: move the bar clear of the top edge zone before the drag.
          const [[start]] = await pathFor(page, "still pan");
          await play(page, session, [[start], [{ ...start, y: start.y + 90 }]]);
        }
        const path = await pathFor(page, action);
        const before = await state(page);
        const tap = action === "Expand" || action === "Restore";
        if (tap)
          console.log(
            `${label}: reduced motion=${before.reducedMotion}, View Transitions=${before.viewTransitions}`,
          );
        const { press, frames, transitions } = await record(
          page,
          session,
          path,
        );
        const reason = failure(action, before, await state(page));
        const { missed, late } = misses(frames, press);
        const mode = tap ? transitionMode(before, transitions) : "";
        const limit = tap ? 2 : 0;
        const ok = !reason && missed <= limit && late === 0;
        runs.push({ mode, ok });
        console.log(
          `${ok ? "PASS" : "FAIL"} ${label}${mode ? " " + mode : ""}: ${frames.length} frames, ${missed} missed, ${late} after 100 ms${reason ? ", " + reason : ""}`,
        );
      } catch (error) {
        console.log(`FAIL ${label}: ${String(error).split("\n")[0]}`);
      }
    }
  }
  const { total, passed, instant, instantPassed, exitCode } = runSummary(
    3 * actions.length,
    runs,
  );
  console.log(`${passed}/${total} runs passed`);
  if (instant) console.log(`${instantPassed}/${instant} instant runs passed`);
  process.exitCode = exitCode;
}

if (cli) {
  const { chromium } = await import("@playwright/test");
  const browser = values.dry
    ? await chromium.launch()
    : await chromium.connectOverCDP(values.cdp);
  try {
    const page = values.dry
      ? await browser.newPage({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        })
      : await browser.contexts()[0].newPage();
    try {
      await measure(page);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
