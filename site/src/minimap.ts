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
    return el;
  }
  const marks = boxes.map(({ el, tool }) => {
    const mark = rect();
    mark.dataset.mark = el.dataset.win;
    if (tool) mark.className = "tool";
    return mark;
  });
  const edges = [rect(), rect(), rect(), rect()];
  let map: Camera;
  let held:
    { id: number; press: Point; offset: Point; dragged: boolean } | undefined;

  function paint(el: HTMLElement, x: number, y: number, w: number, h: number) {
    el.style.transform = `translate(${x}px, ${y}px) scale(${w}, ${h})`;
  }

  // R10: keep a distant mark centered when it reaches the 2 px minimum.
  function project(box: Box) {
    const w = Math.max(2, box.w * map.z);
    const h = Math.max(2, box.h * map.z);
    const p = toScreen(map, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
    return { x: p.x - w / 2, y: p.y - h / 2, w, h };
  }

  function draw() {
    const { camera, view } = sheet;
    const { width, height } = view.mini;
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
      const { x, y, w, h } = project(win);
      paint(marks[i], x, y, w, h);
    });
    const { x, y, w, h } = project(frame);
    paint(edges[0], x, y, w, 2);
    paint(edges[1], x, y + h - 2, w, 2);
    paint(edges[2], x, y, 2, h);
    paint(edges[3], x + w - 2, y, 2, h);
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
      sheet.stop();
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
