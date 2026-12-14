// @vitest-environment node
import { expect, it } from "vitest";
import { isTap } from "../../../site/src/gestures";

it.each([
  [0, 0, true],
  [14.9, 299, true],
  [15, 100, false],
  [16, 100, false],
  [0, 300, false],
  [0, 301, false],
] as const)("R13.g tap at %s px after %s ms is %s", (px, ms, tap) => {
  expect(isTap(px, ms)).toBe(tap);
});
