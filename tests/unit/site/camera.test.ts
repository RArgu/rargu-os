// @vitest-environment node
import { expect, it } from "vitest";
import {
  bounds,
  fit,
  glide,
  startView,
  toScreen,
  toSheet,
  zoomAt,
} from "../../../site/src/camera";
import { LAYOUT } from "../../../site/src/layout";

const camera = { x: -50000, y: 30000, z: 0.4 };
const pointer = { x: 215, y: 126 };
const castle = LAYOUT[0];
const desktop = { x: 190, y: 24, w: 1090, h: 776 };
const phone = { x: 0, y: 70, w: 360, h: 570 };

it("R6 maps negative and distant sheet points in both directions", () => {
  const point = toSheet(camera, pointer);
  expect(point).toEqual({ x: 125537.5, y: -74685 });
  expect(toScreen(camera, point)).toEqual(pointer);
});

it.each([
  [0, 0.1],
  [0.7, 0.7],
  [20, 1.6],
])(
  "R6 keeps the anchor under a moving midpoint at zoom %s",
  (requested, expected) => {
    const end = { x: 400, y: 500 };
    const next = zoomAt(camera, requested, pointer, end);
    expect(next.z).toBe(expected);
    expect(toScreen(next, toSheet(camera, pointer))).toEqual(end);
    expect(
      toScreen(zoomAt(camera, requested, pointer), toSheet(camera, pointer)),
    ).toEqual(pointer);
  },
);

it("R6 fits the window bounds, including a window 5000 px farther right", () => {
  expect(bounds(LAYOUT)).toEqual({ x: 360, y: 80, w: 2600, h: 1434 });
  expect(fit(bounds(LAYOUT), desktop).z).toBeCloseTo(1090 / 2600);
  const far = LAYOUT.map((win) =>
    win.id === "instacad" ? { ...win, x: win.x + 5000 } : win,
  );
  const next = fit(bounds(far), phone);
  expect(next.z).toBe(0.1);
  expect(toScreen(next, { x: 4160, y: 797 })).toEqual({ x: 180, y: 355 });
});

it("R6 limits Fit by height and by the zoom ceiling", () => {
  expect(fit(castle, phone).z).toBeCloseTo(360 / 620);
  expect(fit(castle, { ...desktop, h: 400 }).z).toBeCloseTo(400 / 631);
  expect(fit({ x: 0, y: 0, w: 1, h: 1 }, desktop).z).toBe(1.6);
});

it("R6, R15 glide decays over 0.18 s and stops at the same point at any frame rate", () => {
  expect(glide(camera, { x: 12, y: 16 })).toBeUndefined();
  const motion = glide(camera, { x: 300, y: -400 })!;
  expect(motion.at(0)).toEqual(camera);
  expect(motion.at(0.18).x).toBeCloseTo(camera.x + 54 * (1 - Math.exp(-1)));
  expect(motion.duration).toBeCloseTo(0.18 * Math.log(500 / 20));
  const end = motion.at(motion.duration);
  expect(end.x).toBeCloseTo(camera.x + 54 * 0.96);
  expect(end.y).toBeCloseTo(camera.y - 72 * 0.96);
  expect(motion.at(Infinity)).toEqual(end);
});

it("R12 starts at 100% or fits CastleSiege on a small desktop", () => {
  const start = startView(castle, desktop, false);
  expect(start.z).toBe(1);
  expect(toScreen(start, castle)).toEqual({ x: 214, y: 48 });
  const tight = { ...desktop, w: castle.w + 23 };
  expect(startView(castle, tight, false)).toEqual(fit(castle, tight, 1));
  const small = startView(castle, { ...desktop, w: 571, h: 676 }, false);
  expect(small.z).toBeCloseTo(571 / 620);
  expect(toScreen(small, castle).x).toBeCloseTo(190);
});

it("R12 uses the phone width even in a short view", () => {
  const start = startView(castle, { ...phone, h: 180 }, true);
  expect(start.z).toBeCloseTo(328 / 620);
  expect(toScreen(start, castle)).toEqual({ x: 16, y: 86 });
});
