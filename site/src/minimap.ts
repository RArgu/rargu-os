import {
  bounds,
  toScreen,
  toSheet,
  type Box,
  type Camera,
  type Point,
} from "./camera.ts";
import type { Sheet } from "./gestures.ts";
import type { Win } from "./windows.ts";

export function minimap(
  mini: HTMLElement,
  boxes: Win[],
  sheet: Sheet,
  refresh: () => void,
  signal: AbortSignal,
) {
  function rect() {
    const el = document.createElement("span");
    mini.append(el);
    // Go/no-go 1: compare the original strings before CSS rounds the coordinates.
    let last = "";
    function transform(value: string) {
      if (value === last) return;
      el.style.transform = value;
      last = value;
    }
    return { el, transform };
  }
  const marks = boxes.map(({ el, tool }) => {
    const { el: mark, transform } = rect();
    mark.dataset.mark = el.dataset.win;
    if (tool) mark.className = "tool";
    return transform;
  });
  const { el: viewBox, transform: moveView } = rect();
  viewBox.className = "view";
  let boxWidth = 0;
  let boxHeight = 0;
  let map: Camera;
  let held:
    { id: number; press: Point; offset: Point; dragged: boolean } | undefined;

  function midpoint(box: Box) {
    return toScreen(map, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
  }

  function draw() {
    const { camera, view } = sheet;
    const { left, top, width, height } = view.mini;
    const frame = {
      ...toSheet(camera, { x: 0, y: 0 }),
      w: view.w / camera.z,
      h: view.h / camera.z,
    };
    // R10: keep the projection fixed until capture ends.
    if (!held) {
      const b = bounds([...boxes, frame]);
      const z = Math.min((width - 12) / b.w, (height - 12) / b.h);
      map = {
        x: width / 2 - (b.x + b.w / 2) * z,
        y: height / 2 - (b.y + b.h / 2) * z,
        z,
      };
    }
    boxes.forEach((win, i) => {
      // R10: keep a distant mark centered at the 2 px minimum.
      const { x, y } = midpoint(win);
      const w = Math.max(2, win.w * map.z);
      const h = Math.max(2, win.h * map.z);
      marks[i](`translate(${x - w / 2}px, ${y - h / 2}px) scale(${w}, ${h})`);
    });

    // R10, owner's T11 preview: four scaled edges split at fractional pixel ratios.
    const dpr = devicePixelRatio;
    const snap = (px: number) => Math.round(px * dpr) / dpr;
    // Leave a clear center between the two 2 px borders even at a distance.
    const size = (length: number) =>
      2 * snap(Math.max(3, (length * map.z) / 2));
    // R7: snapping the half-sizes separately keeps translation from resizing the box.
    const w = size(frame.w);
    const h = size(frame.h);
    if (boxWidth !== w) {
      viewBox.style.width = `${w}px`;
      boxWidth = w;
    }
    if (boxHeight !== h) {
      viewBox.style.height = `${h}px`;
      boxHeight = h;
    }
    const p = midpoint(frame);
    const x = snap(left + p.x) - left - w / 2;
    const y = snap(top + p.y) - top - h / 2;
    moveView(`translate(${x}px, ${y}px)`);
  }

  function point(e: PointerEvent) {
    const { left, top } = sheet.view.mini;
    return toSheet(map, { x: e.clientX - left, y: e.clientY - top });
  }

  function center(p: Point, offset: Point) {
    const { w, h } = sheet.view;
    const { z } = sheet.camera;
    sheet.move({
      x: w / 2 - (p.x - offset.x) * z,
      y: h / 2 - (p.y - offset.y) * z,
      z,
    });
  }

  const zero = { x: 0, y: 0 };
  const options = { signal };
  mini.addEventListener(
    "pointerdown",
    (e) => {
      if (held || e.button !== 0 || !e.isPrimary) return;
      mini.setPointerCapture(e.pointerId);
      sheet.press(mini);
      const press = point(e);
      const { w, h } = sheet.view;
      const c = toSheet(sheet.camera, { x: w / 2, y: h / 2 });
      const offset = { x: press.x - c.x, y: press.y - c.y };
      // R10.c: grab inside the view box without a jump. Outside, jump to the press.
      const inside =
        Math.abs(offset.x) * sheet.camera.z <= w / 2 &&
        Math.abs(offset.y) * sheet.camera.z <= h / 2;
      held = {
        id: e.pointerId,
        press,
        offset: inside ? offset : zero,
        dragged: false,
      };
      if (!inside) center(press, zero);
    },
    options,
  );
  function follow(e: PointerEvent) {
    if (held?.id !== e.pointerId) return;
    const p = point(e);
    held.dragged ||= p.x !== held.press.x || p.y !== held.press.y;
    if (held.dragged) center(p, held.offset);
    else if (e.type === "pointerup") center(p, zero);
  }

  function release(e?: PointerEvent) {
    if (!held || (e && e.pointerId !== held.id)) return;
    if (e?.type === "pointerup") follow(e);
    const { id } = held;
    held = undefined;
    sheet.release(mini);
    if (mini.hasPointerCapture(id)) mini.releasePointerCapture(id);
    refresh();
  }
  mini.addEventListener("pointermove", follow, options);
  mini.addEventListener("pointerup", release, options);
  mini.addEventListener("pointercancel", release, options);
  mini.addEventListener("lostpointercapture", release, options);
  window.addEventListener("blur", () => release(), options);
  return { draw, release };
}
