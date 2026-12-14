// @vitest-environment node
import { expect, it } from "vitest";
import { is60Hz, misses, transitionMode } from "../../../scripts/measure.ts";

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
  expect(transitionMode({ ...normal, viewTransitions: false }, none)).toBe(
    "instant",
  );
});
