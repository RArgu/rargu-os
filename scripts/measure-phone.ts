// 017 Go/no-go 1: npm run site:preview, then node scripts/measure-phone.ts [--dry] [--hint=site|none|prepared].
// USB: adb forward tcp:9222 localabstract:chrome_devtools_remote
//      adb reverse tcp:4174 tcp:4174
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import type { CDPSession, Page } from "@playwright/test";
import {
  interval,
  is60Hz,
  scoreInput,
  misses,
  runSummary,
  scoreTrace,
  transitionMode,
  type TraceEvent,
} from "./measure.ts";

const cli =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const { values } = parseArgs({
  args: cli ? process.argv.slice(2) : [],
  options: {
    dry: { type: "boolean" },
    hint: { type: "string", default: "site" },
    url: { type: "string", default: "http://localhost:4174" },
    cdp: { type: "string", default: "http://127.0.0.1:9222" },
    "drag-selector": { type: "string", default: ".bar .t" },
  },
});
if (!["site", "none", "prepared"].includes(values.hint))
  throw new Error("--hint must be site, none or prepared");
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

async function installHint(page: Page) {
  if (values.hint === "site") return;
  await page.addInitScript((prepared) => {
    // The module runs between interactive and DOMContentLoaded.
    document.addEventListener(
      prepared ? "DOMContentLoaded" : "readystatechange",
      () => {
        const style = document.getElementById("world")?.style;
        if (!style) return;
        const value = prepared ? "transform" : "";
        style.setProperty("will-change", value);
        Object.defineProperty(style, "willChange", {
          configurable: true,
          get: () => value,
          set: () => {},
        });
      },
      { once: true },
    );
  }, values.hint === "prepared");
}

async function ready(page: Page) {
  await page.goto(base.href, { waitUntil: "networkidle" });
  await page.evaluate(
    async ({ selector, hint }) => {
      if (!document.documentElement.classList.contains("sheet"))
        throw new Error("The sheet did not start");
      const style = document.getElementById("world")!.style;
      if (
        hint !== "site" &&
        (!Object.hasOwn(style, "willChange") ||
          style.getPropertyValue("will-change") !==
            (hint === "prepared" ? "transform" : ""))
      )
        throw new Error("Failed to install --hint=" + hint);
      await document.fonts.ready;
      await document
        .querySelector<HTMLImageElement>(selector + " img")!
        .decode();
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    },
    { selector: castle, hint: values.hint },
  );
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
      // 019 R9: on a phone the start control lies over the whole still.
      const still =
        selector === "img" &&
        !!hit?.closest(".app-state .start") &&
        target.closest(".demo-area")!.contains(hit);
      if (
        paper ? !hit?.matches("#vp, #world") : !target.contains(hit) && !still
      )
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

export async function play(page: Page, session: CDPSession, path: Point[][]) {
  async function touch(
    type: "touchStart" | "touchMove" | "touchEnd",
    touchPoints: Point[],
  ) {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    if (type !== "touchMove")
      await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await touch("touchStart", path[0]);
  // Sol: waiting for a reply and a frame per move halved the replay rate.
  const sends: number[] = [];
  const replies = [];
  const errors: unknown[] = [];
  const start = performance.now();
  for (let i = 1; i < path.length; i++) {
    const deadline = start + (i - 1) * interval;
    // Windows timers can wake 15.6 ms late. Yield to CDP near the deadline.
    const wait = deadline - performance.now() - 8;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    while (performance.now() < deadline)
      await new Promise<void>((resolve) => setImmediate(resolve));
    sends.push(performance.now() - start);
    replies.push(
      touch("touchMove", path[i]).catch((error) => errors.push(error)),
    );
  }
  await Promise.all(replies);
  // T5: a fast release can suppress the next tap. Keep the edge held, too.
  if (path.length > 1) await page.waitForTimeout(200);
  await touch("touchEnd", []);
  if (errors.length) throw errors[0];
  return sends;
}

async function recordFrames(page: Page, session: CDPSession, path: Point[][]) {
  const stop = await page.evaluateHandle(async (tap) => {
    const frames = [await new Promise<number>(requestAnimationFrame)];
    const transitions = { started: 0, finished: 0 };
    let pending: Promise<unknown> | undefined;
    const start = document.startViewTransition;
    if (tap && typeof start === "function") {
      document.startViewTransition = (update) => {
        const transition = start.call(document, update);
        transitions.started++;
        // R14: a skipped capture can fulfill finished but reject ready.
        pending = Promise.all([transition.ready, transition.finished]).then(
          () => transitions.finished++,
          () => {},
        );
        return transition;
      };
    }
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
    return async (complete: boolean) => {
      let timeout: number | undefined;
      try {
        if (complete) {
          // R14: mark the final paint, without scoring the rest of the timeout.
          if (pending)
            await Promise.race([
              pending,
              new Promise((resolve) => {
                timeout = window.setTimeout(resolve, 600);
              }),
            ]);
          await new Promise(requestAnimationFrame);
          console.timeStamp("measure-end");
        }
        return { press, frames, transitions };
      } finally {
        clearTimeout(timeout);
        window.removeEventListener("pointerdown", down, true);
        cancelAnimationFrame(frame);
        if (tap && typeof start === "function")
          document.startViewTransition = start;
      }
    };
  }, path.length === 1);
  let sample;
  let sends;
  try {
    sends = await play(page, session, path);
  } finally {
    sample = await stop.evaluate(
      (finish, complete) => finish(complete),
      !!sends,
    );
    await stop.dispose();
  }
  return { ...sample, sends };
}

async function endTrace(session: CDPSession) {
  type Result = { dataLossOccurred: boolean };
  let finish!: (result: Result) => void;
  const complete = new Promise<Result>((resolve) => {
    finish = resolve;
  });
  session.once("Tracing.tracingComplete", finish);
  try {
    await session.send("Tracing.end");
    if ((await complete).dataLossOccurred)
      throw new Error("Incomplete Chrome trace");
  } finally {
    session.off("Tracing.tracingComplete", finish);
  }
}

export async function record(page: Page, session: CDPSession, path: Point[][]) {
  const events: TraceEvent[] = [];
  const collect = ({ value }: { value: unknown[] }) => {
    for (const event of value as TraceEvent[])
      if (
        event.name === "PipelineReporter" ||
        event.name === "EventDispatch" ||
        event.name === "TimeStamp"
      )
        events.push(event);
  };
  session.on("Tracing.dataCollected", collect);
  try {
    await session.send("Tracing.start", {
      categories:
        "benchmark,cc,viz,devtools.timeline,disabled-by-default-devtools.timeline.frame,input",
      transferMode: "ReportEvents",
    });
    let sample;
    try {
      sample = await recordFrames(page, session, path);
      // Let outstanding reporters finish after the marked window.
      await page.waitForTimeout(150);
    } finally {
      await endTrace(session);
    }
    return { ...sample, ...scoreTrace(events, path.length === 1) };
  } finally {
    session.off("Tracing.dataCollected", collect);
  }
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
  await installHint(page);
  await ready(page);
  const idle = await refreshInterval(page);
  console.log(
    `${values.dry ? "Dry" : "Phone"} hint=${values.hint}, idle refresh interval: ${idle.toFixed(2)} ms`,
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
        const {
          press,
          frames,
          transitions,
          sends,
          dropped,
          lateDropped,
          latency,
          renderOK,
        } = await record(page, session, path);
        const { slow, inputOK } = scoreInput(sends);
        const input = inputOK ? "input OK" : "input late";
        if (sends.length)
          console.log(
            `${label} move sends (ms): ${sends.map((ms) => ms.toFixed(2)).join(" ")}`,
          );
        const reason = failure(action, before, await state(page));
        const { missed, late } = misses(frames, press);
        const mode = tap ? transitionMode(before, transitions) : "";
        const ok = !reason && renderOK && inputOK;
        runs.push({ action, run, mode, ok, dropped, latency });
        console.log(
          `${ok ? "PASS" : "FAIL"} ${label}${mode ? " " + mode : ""}: ` +
            `render ${renderOK ? "OK" : "FAIL"} dropped=${dropped} (${lateDropped} after 100 ms), ` +
            `rAF missed=${missed} late=${late}, ${tap ? "press" : "first move"} to screen=${latency.toFixed(1)} ms, ` +
            `${input}${tap ? "" : ` (${slow}/${sends.length} over 8 ms)`}${reason ? ", " + reason : ""}`,
        );
      } catch (error) {
        console.log(`FAIL ${label}: ${String(error).split("\n")[0]}`);
      }
    }
  }
  for (const action of actions) {
    const scores = runs.filter((r) => r.action === action);
    const drops = [1, 2, 3].map(
      (n) => scores.find((r) => r.run === n)?.dropped ?? "-",
    );
    const times = scores.map((r) => r.latency).sort((a, b) => a - b);
    const mid = Math.floor(times.length / 2);
    const median =
      times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
    const from =
      action === "Expand" || action === "Restore" ? "press" : "first move";
    console.log(
      `${action}: dropped=[${drops.join(", ")}], median ${from} to screen=${times.length ? median.toFixed(1) + " ms" : "-"}`,
    );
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
