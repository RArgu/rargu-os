// @vitest-environment node
import { EventEmitter } from "node:events";
import type { CDPSession, Page } from "@playwright/test";
import { expect, it, vi } from "vitest";
import { play, record } from "../../../scripts/measure-phone.ts";
import {
  is60Hz,
  misses,
  runSummary,
  scoreInput,
  scoreTrace,
  transitionMode,
} from "../../../scripts/measure.ts";

it("Go/no-go 1 counts against 16.7 ms even at half speed", () => {
  expect(misses([0, 33.4, 66.8], 0)).toEqual({ missed: 2, late: 0 });
  for (const ms of [15.03, 16.7, 18.37]) expect(is60Hz(ms)).toBe(true);
  for (const ms of [15, 18.4, 33.4]) expect(is60Hz(ms)).toBe(false);
});

it("Go/no-go 1 splits a gap across 100 ms from the press", () => {
  // Go/no-go 1: the misses fall 96.7 ms and 113.4 ms after the press.
  expect(misses([100, 150.1], 20)).toEqual({ missed: 2, late: 1 });
});

const dispatch = (type: string, ts: number, pid = 1) => ({
  name: "EventDispatch",
  pid,
  ts,
  args: { data: { type } },
});
const end = {
  name: "TimeStamp",
  pid: 1,
  ts: 400_000,
  args: { data: { message: "measure-end" } },
};
const drop = (ts: number, reason: string, affects = true) => ({
  name: "PipelineReporter",
  pid: 1,
  ts,
  args: {
    frame_reporter: {
      state: "STATE_DROPPED",
      affects_smoothness: affects,
      reason,
    },
  },
});
const presented = (ts: number) => ({
  name: "PipelineReporter",
  pid: 1,
  ts,
  ph: "b",
  id2: { local: "0x7" },
  args: { frame_reporter: { state: "STATE_PRESENTED_ALL" } },
});
const finish = (ts: number) => ({
  name: "PipelineReporter",
  pid: 1,
  ts,
  ph: "e",
  id2: { local: "0x7" },
});

it("counts FORKED and BACKFILL drops only in the page's action window", () => {
  const events = [
    dispatch("pointerdown", 1, 2),
    drop(9_999, "FORKED"),
    dispatch("pointerdown", 10_000),
    drop(11_000, "FORKED"),
    drop(12_000, "BACKFILL", false),
    { ...drop(13_000, "FORKED"), pid: 2 },
    presented(14_000),
    finish(20_000),
    dispatch("pointermove", 25_000, 2),
    dispatch("pointermove", 30_000),
    presented(29_000),
    finish(111_500),
    drop(110_001, "BACKFILL"),
    presented(120_000),
    finish(140_000),
    end,
    drop(400_001, "BACKFILL"),
  ];
  expect(scoreTrace(events.reverse(), false)).toEqual({
    dropped: 2,
    lateDropped: 1,
    latency: 81.5,
    renderOK: false,
  });
});

it("allows two tap drops through 100 ms from the earliest press and none later", () => {
  const tap = [
    dispatch("touchstart", 10_000),
    dispatch("pointerdown", 15_000),
    presented(20_000),
    finish(45_000),
    end,
  ];
  const two = [...tap, drop(10_000, "FORKED"), drop(110_000, "BACKFILL")];
  expect(scoreTrace(two, true)).toEqual({
    dropped: 2,
    lateDropped: 0,
    latency: 35,
    renderOK: true,
  });
  expect(scoreTrace([...two, drop(50_000, "FORKED")], true).renderOK).toBe(
    false,
  );
  expect(scoreTrace([...tap, drop(110_001, "BACKFILL")], true).renderOK).toBe(
    false,
  );
  const pan = [...tap, dispatch("pointermove", 18_000)];
  expect(scoreTrace(pan, false).renderOK).toBe(true);
  expect(scoreTrace([...pan, drop(40_000, "FORKED")], false).renderOK).toBe(
    false,
  );
});

it("rejects incomplete traces instead of reporting zero drops", () => {
  const press = dispatch("pointerdown", 10_000);
  expect(() => scoreTrace([press], true)).toThrow(/end/);
  expect(() => scoreTrace([end], true)).toThrow(/press/);
  expect(() => scoreTrace([press, end], false)).toThrow(/move/);
  expect(() => scoreTrace([press, presented(12_000), end], true)).toThrow(
    /present/i,
  );
});

it("checks send times against fixed deadlines with an 8 ms allowance", () => {
  expect(scoreInput([8, 25, 42, 50.1])).toEqual({ slow: 2, inputOK: true });
  expect(scoreInput([8.1, 25, 42, 50.1])).toEqual({ slow: 3, inputOK: false });
});

it("sends 48 moves in order before their replies and holds after the last reply", async () => {
  vi.useFakeTimers();
  try {
    const path = Array.from({ length: 49 }, (_, x) => [{ x, y: 1, id: 0 }]);
    const sent: string[] = [];
    let reply!: () => void;
    const pending = new Promise<void>((resolve) => {
      reply = resolve;
    });
    const session = {
      send(
        _: string,
        { type, touchPoints }: { type: string; touchPoints: { x: number }[] },
      ) {
        sent.push(type);
        if (type !== "touchMove") return;
        expect(touchPoints[0].x).toBe(sent.length - 1);
        return pending;
      },
    } as unknown as CDPSession;
    const evaluate = vi.fn();
    const page = {
      evaluate,
      waitForTimeout: (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms)),
    } as unknown as Page;
    const replay = play(page, session, path);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toEqual(["touchStart", ...Array(48).fill("touchMove")]);
    expect(evaluate).toHaveBeenCalledTimes(1);
    reply();
    await vi.advanceTimersByTimeAsync(199);
    expect(sent).toHaveLength(49);
    await vi.advanceTimersByTimeAsync(1);
    const sends = await replay;
    expect(sends).toHaveLength(48);
    sends.forEach((ms, i) => {
      expect(ms).toBeGreaterThanOrEqual(i * 16.7);
      expect(ms).toBeLessThan(i * 16.7 + 2);
    });
    expect(sent.at(-1)).toBe("touchEnd");
    expect(evaluate).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it("Go/no-go 1 requires a complete View Transition for Expand and Restore", () => {
  const normal = { reducedMotion: false, viewTransitions: true };
  const none = { started: 0, finished: 0 };
  expect(() => transitionMode(normal, none)).toThrow(/transition/i);
  expect(() => transitionMode(normal, { started: 1, finished: 0 })).toThrow(
    /transition/i,
  );
  expect(transitionMode(normal, { started: 1, finished: 1 })).toBe("animated");
  expect(transitionMode({ ...normal, reducedMotion: true }, none)).toBe(
    "instant",
  );
  expect(() =>
    transitionMode({ ...normal, viewTransitions: false }, none),
  ).toThrow(/transition/i);
});

it("Go/no-go 1 fails a run without View Transitions unless motion is reduced", () => {
  const gestures = Array.from({ length: 15 }, () => ({ mode: "", ok: true }));
  const taps = (reducedMotion: boolean, viewTransitions: boolean) =>
    Array.from({ length: 6 }, () => {
      const count = !reducedMotion && viewTransitions ? 1 : 0;
      return {
        mode: transitionMode(
          { reducedMotion, viewTransitions },
          { started: count, finished: count },
        ),
        ok: true,
      };
    });
  expect(runSummary(21, [...gestures, ...taps(false, true)])).toMatchObject({
    total: 21,
    passed: 21,
    instant: 0,
    exitCode: 0,
  });
  // R2-4: a thrown action has no sample and still counts against the total.
  expect(() => taps(false, false)).toThrow(/transition/i);
  expect(runSummary(21, gestures)).toMatchObject({
    total: 21,
    passed: 15,
    instant: 0,
    exitCode: 1,
  });
  const instant = taps(true, false);
  expect(runSummary(21, [...gestures, ...instant])).toEqual({
    total: 15,
    passed: 15,
    instant: 6,
    instantPassed: 6,
    exitCode: 0,
  });
  instant[0].ok = false;
  expect(runSummary(21, [...gestures, ...instant]).exitCode).toBe(1);
});

it("R2-7 stops the recorder when touch input fails", async () => {
  const start = vi.fn();
  const cancel = vi.fn();
  const request = vi
    .fn()
    .mockImplementationOnce((frame: FrameRequestCallback) => frame(0))
    .mockReturnValue(42);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", { startViewTransition: start });
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", cancel);
  // R2-7: run the page callback here so the test needs no browser.
  const page = {
    async evaluateHandle(
      install: (tap: boolean) => Promise<() => void>,
      tap: boolean,
    ) {
      const stop = await install(tap);
      return {
        evaluate: (read: (fn: typeof stop) => void) => read(stop),
        dispose: vi.fn(),
      };
    },
  } as unknown as Page;
  const cdp = new EventEmitter();
  const session = Object.assign(cdp, {
    send(method: string) {
      if (method === "Tracing.start") return;
      if (method === "Tracing.end") {
        cdp.emit("Tracing.tracingComplete", { dataLossOccurred: false });
        return;
      }
      expect(document.startViewTransition).not.toBe(start);
      throw new Error("touch failed");
    },
  }) as unknown as CDPSession;
  try {
    await expect(
      record(page, session, [[{ x: 1, y: 1, id: 0 }]]),
    ).rejects.toThrow("touch failed");
    expect(document.startViewTransition).toBe(start);
    expect(cancel).toHaveBeenCalledWith(42);
    expect(cdp.eventNames()).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
