import type { CDPSession, Page } from "@playwright/test";
import type { TraceEvent } from "../../scripts/measure.ts";
import { expect, test } from "../e2e/helpers";
import { countReads } from "./layout-reads";

test.use({ headless: true });
test.skip(
  ({ browserName, isMobile, viewport }) =>
    browserName !== "chromium" ||
    !isMobile ||
    viewport?.width !== 390 ||
    viewport.height !== 844,
  "Chromium 390 × 844 touch profile",
);

// Same dropped-frame rule as scoreTrace. This wheel pan has no pointerdown.
function diagnostics(events: TraceEvent[]) {
  const mark = (name: string) =>
    events.find(
      (e) => e.name === "TimeStamp" && e.args?.data?.message === name,
    );
  const start = mark("pan-start"),
    end = mark("pan-end");
  if (!start || !end) return "Missing pan markers in Chrome trace";
  const pan = events.filter(
    (e) => e.pid === start.pid && e.ts >= start.ts && e.ts <= end.ts,
  );
  const frames = pan.filter(
    (e) => e.name === "PipelineReporter" && e.args?.frame_reporter,
  );
  const dropped = frames.filter((e) => {
    const frame = e.args!.frame_reporter!;
    return frame.state === "STATE_DROPPED" && frame.affects_smoothness;
  });
  function total(name: string) {
    const tasks = pan.filter((e) => e.name === name && e.dur !== undefined);
    const us = tasks.reduce((sum, e) => sum + e.dur!, 0);
    return tasks.length ? `${(us / 1000).toFixed(2)} ms` : "no samples";
  }
  return `Dropped frames ${frames.length ? dropped.length : "no reporters"}, Paint ${total("Paint")}, RasterTask ${total("RasterTask")}`;
}

async function startTrace(session: CDPSession) {
  const events: TraceEvent[] = [];
  const names = new Set([
    "TimeStamp",
    "PipelineReporter",
    "Paint",
    "RasterTask",
  ]);
  session.on("Tracing.dataCollected", ({ value }: { value: unknown[] }) => {
    for (const e of value as TraceEvent[])
      if (names.has(e.name)) events.push(e);
  });
  await session.send("Tracing.start", {
    categories:
      "benchmark,cc,viz,devtools.timeline,disabled-by-default-devtools.timeline.frame",
    transferMode: "ReportEvents",
  });
  return async () => {
    const complete = new Promise<boolean>((resolve) => {
      session.once("Tracing.tracingComplete", (e) =>
        resolve(e.dataLossOccurred),
      );
    });
    await session.send("Tracing.end");
    const incomplete = await complete;
    console.log(diagnostics(events), incomplete ? "(incomplete trace)" : "");
  };
}

async function pan(page: Page) {
  const reads = await countReads(page);
  return reads.evaluate(async (log) => {
    if (!PerformanceObserver.supportedEntryTypes.includes("longtask"))
      throw new Error("Long Tasks API unavailable");
    const tasks: PerformanceEntry[] = [];
    const observer = new PerformanceObserver((list) =>
      tasks.push(...list.getEntries()),
    );
    observer.observe({ type: "longtask", buffered: true });

    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const x = () => new DOMMatrix(world.style.transform).e;
    const canvas = document.querySelector<HTMLCanvasElement>(".cw canvas")!;
    const ctx = canvas.getContext("2d")!;
    const clear = ctx.clearRect.bind(ctx);
    let draws = 0;
    ctx.clearRect = (...args) => {
      draws++;
      clear(...args);
    };
    const pages = () =>
      parseInt(document.querySelector(".cr-stat")!.textContent!);
    const hour = () =>
      Number(document.querySelector(".ins-t")!.textContent!.match(/\d+/)![0]);

    const frame = () => new Promise<number>(requestAnimationFrame);
    await frame();
    const before = { x: x(), pages: pages(), hour: hour() };
    draws = log.length = 0;
    console.timeStamp("pan-start");
    const start = performance.now();
    // 90 CSS px/s, independent of the headless display's frame rate.
    let distance = 0;
    while (distance < 180) {
      const next = Math.min(180, (performance.now() - start) * 0.09);
      vp.dispatchEvent(new WheelEvent("wheel", { deltaX: next - distance }));
      distance = next;
      await frame();
    }
    const end = performance.now();
    console.timeStamp("pan-end");
    const sample = {
      ms: end - start,
      distance: before.x - x(),
      castleWarsDraws: draws,
      crawlerPages: pages() - before.pages,
      insiderStart: before.hour,
      insiderEnd: hour(),
      reads: log.slice(),
    };
    // The last frame's task can finish after the marker. Include any overlap.
    await frame();
    await frame();
    tasks.push(...observer.takeRecords());
    observer.disconnect();
    const longTasks = tasks
      .filter(
        (e) =>
          e.startTime < end &&
          e.startTime + e.duration > start &&
          e.duration > 50,
      )
      .map((e) => ({ at: e.startTime - start, ms: e.duration }));
    return { ...sample, longTasks };
  });
}

test("018 Go/no-go 3, R4.b: two-second pan with Crawler, Castle Wars and Insider at 4× CPU slowdown", async ({
  page,
}) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/");
  await expect(page.locator(".demo-ready")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".crawl")).toBeInViewport();
  await expect(page.locator(".cw canvas")).not.toBeInViewport();
  await expect(page.locator(".ins canvas")).not.toBeInViewport();

  const finish = await startTrace(session);
  const result = await pan(page).finally(finish);
  console.log("018 phone pan", result);
  for (const selector of [".crawl", ".cw canvas", ".ins canvas"])
    await expect(page.locator(selector)).toBeInViewport();
  expect(result.distance).toBeCloseTo(180, 1);
  expect(result.crawlerPages).toBeGreaterThan(0);
  expect(result.castleWarsDraws).toBeGreaterThan(0);
  // The unseen chart starts complete. First sight rewinds it, then its timer advances.
  expect(result.insiderStart).toBe(159);
  expect(result.insiderEnd).toBeGreaterThan(0);
  expect(result.insiderEnd).toBeLessThan(159);
  expect(result.reads).toEqual([]);
  expect(result.longTasks).toEqual([]);
});
