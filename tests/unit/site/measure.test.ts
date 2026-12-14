// @vitest-environment node
import type { CDPSession, Page } from "@playwright/test";
import { expect, it, vi } from "vitest";
import { record } from "../../../scripts/measure-phone.ts";
import {
  is60Hz,
  misses,
  runSummary,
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
      return { evaluate: (read: (fn: typeof stop) => void) => read(stop) };
    },
  } as unknown as Page;
  const session = {
    send() {
      expect(document.startViewTransition).not.toBe(start);
      throw new Error("touch failed");
    },
  } as unknown as CDPSession;
  try {
    await expect(
      record(page, session, [[{ x: 1, y: 1, id: 0 }]]),
    ).rejects.toThrow("touch failed");
    expect(document.startViewTransition).toBe(start);
    expect(cancel).toHaveBeenCalledWith(42);
  } finally {
    vi.unstubAllGlobals();
  }
});
