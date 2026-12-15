import { zoomAt, type Box, type Camera, type Point } from "./camera.ts";
import { inApp, type liveAreas } from "./live.ts";
import type { windows } from "./windows.ts";

export interface Sheet {
  expanded: boolean;
  readonly camera: Camera;
  readonly view: {
    w: number;
    h: number;
    free: Box;
    barHeight: number;
    mini: DOMRect;
    mapbox: DOMRect;
  };
  schedule(): void;
  move(camera: Camera): void;
  press(target: HTMLElement): void;
  release(target: HTMLElement): void;
  stop(): void;
  fit(): void;
  flick(velocity: Point): void;
}

const point = (e: Pick<MouseEvent, "clientX" | "clientY">) => ({
  x: e.clientX,
  y: e.clientY,
});

export const tapLimit = 15;
// 018 R5: Pause and Replay are demo buttons in the bar.
const demoButton =
  ".demo-area button:not(.cover, .start), .cr-pause, .ins-replay";

// R13.g: both limits are exclusive.
export function isTap(distance: number, duration: number) {
  return distance < tapLimit && duration < 300;
}

function distanceFrom(start: Point, e: MouseEvent) {
  return Math.hypot(e.clientX - start.x, e.clientY - start.y);
}

export function gestures(
  vp: HTMLElement,
  sheet: Sheet,
  wins: ReturnType<typeof windows>,
  live: ReturnType<typeof liveAreas>,
  signal: AbortSignal,
) {
  const options = { signal };
  const fingers = new Map<number, Point & { owner: Element }>();
  const samples: PointerEvent[] = [];
  let drag: ReturnType<typeof wins.press>;
  let pending = false;
  let cancelClick = false;
  let expandedPress: Point | undefined;
  type Anchor = { camera: Camera; center: Point };
  let pinch: (Anchor & { distance: number }) | undefined;
  let safari: Anchor | undefined;

  function pan(dx: number, dy: number) {
    const { x, y, z } = sheet.camera;
    sheet.move({ x: x + dx, y: y + dy, z });
  }

  function pair() {
    const [a, b] = fingers.values();
    return {
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  function down(e: PointerEvent) {
    // 018 R5: an expanded demo button also ignores a mouse press that moves.
    expandedPress =
      sheet.expanded &&
      e.pointerType === "mouse" &&
      (e.target as Element).closest(demoButton)
        ? point(e)
        : undefined;
    if (sheet.expanded || e.button !== 0 || fingers.size >= 2) return;
    if (!fingers.size && !e.isPrimary) return;
    const target = e.target as Element;
    if (!fingers.size) cancelClick = false;
    const win = !fingers.size ? wins.press(target) : undefined;
    if (inApp(e)) return; // R13 rule 3 applies to every contact.
    if (drag) {
      e.preventDefault(); // R13 rule 2: the second finger cannot join a drag.
      return;
    }
    let owner: Element = vp;
    if (!fingers.size) {
      const control = target.closest("button, a");
      const bar = target.closest(".bar");
      if (
        bar &&
        (e.pointerType !== "touch" ||
          sheet.view.barHeight * sheet.camera.z >= 24)
      )
        drag = win;
      if (e.pointerType === "mouse" && win && !drag && !control) return;
      // R9, R13: preserve native clicks and bar double-clicks under capture.
      owner = control ?? bar ?? vp;
      pending = !!control || (!win && !!live.active);
    } else if (e.pointerType !== "touch" || samples[0].pointerType !== "touch")
      return;

    owner.setPointerCapture(e.pointerId);
    sheet.press(vp);
    safari = undefined;
    fingers.set(e.pointerId, { ...point(e), owner });
    if (fingers.size === 2) {
      cancelClick = true;
      pending = false;
      pinch = { ...pair(), camera: sheet.camera };
      return;
    }
    if (!pending && drag) {
      e.preventDefault();
      wins.hold(drag, point(e));
    } else if (!pending && e.pointerType === "mouse") {
      e.preventDefault();
      vp.focus({ preventScroll: true });
    }
    samples.push(e);
  }

  function move(e: PointerEvent) {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    if (pending) {
      // R13 rule 4: include the first 15 px once a press becomes a move.
      if (distanceFrom(last, e) < tapLimit) return;
      cancelClick = true;
      if (e.pointerType === "mouse" && last.owner.matches(demoButton)) return;
      pending = false;
      if (drag) wins.hold(drag, last);
    }
    fingers.set(e.pointerId, { ...point(e), owner: last.owner });
    if (drag) return wins.drag(point(e));
    if (pinch) {
      const { center, distance } = pair();
      const z = (pinch.camera.z * distance) / Math.max(1, pinch.distance);
      sheet.move(zoomAt(pinch.camera, z, pinch.center, center));
    } else {
      pan(e.clientX - last.x, e.clientY - last.y);
      samples.push(e);
      if (samples.length > 8) samples.shift();
    }
  }

  // R13 rule 5: losing either contact ends the entire gesture.
  function clear() {
    wins.release();
    drag = undefined;
    pending = false;
    pinch = safari = undefined;
    samples.length = 0;
    sheet.release(vp);
    for (const [id, { owner }] of fingers)
      if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
    fingers.clear();
  }

  function end(e: PointerEvent) {
    const start = fingers.get(e.pointerId);
    if (!start) return;
    if (e.type === "pointerup" && pending) {
      // R13.c–d: the paper dismisses on release. Controls keep their native click.
      const duration =
        e.pointerType === "mouse" ? 0 : e.timeStamp - samples[0].timeStamp;
      if (isTap(distanceFrom(start, e), duration)) {
        if (start.owner === vp) live.leave();
      } else {
        cancelClick = true;
        move(e);
      }
    }
    if (e.type === "pointerup" && drag) wins.drag(point(e));
    if (e.type === "pointerup" && !pinch && !drag && !pending) {
      const first = samples.find((s) => e.timeStamp - s.timeStamp < 80);
      const last = samples.at(-1)!;
      if (first && last.timeStamp > first.timeStamp) {
        const dt = (last.timeStamp - first.timeStamp) / 1000;
        sheet.flick({
          x: (last.clientX - first.clientX) / dt,
          y: (last.clientY - first.clientY) / dt,
        });
      }
    }
    clear();
  }

  vp.addEventListener("pointerdown", down, options);
  vp.addEventListener("pointermove", move, options);
  vp.addEventListener("pointerup", end, options);
  vp.addEventListener("pointercancel", end, options);
  vp.addEventListener("lostpointercapture", end, options);
  vp.addEventListener(
    "dragstart",
    (e) => {
      if (!sheet.expanded && !inApp(e)) e.preventDefault();
    },
    options,
  );
  vp.addEventListener(
    "click",
    (e) => {
      const moved = sheet.expanded
        ? expandedPress && distanceFrom(expandedPress, e) >= tapLimit
        : cancelClick;
      if (!e.detail || !moved) return;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true, signal },
  );
  window.addEventListener("blur", clear, options);

  // A gesture of the sheet makes the iframes deaf: stop the browser's own zoom here.
  const busy = () => vp.classList.contains("panning");
  vp.addEventListener(
    "wheel",
    (e) => {
      if (sheet.expanded) return;
      const app = inApp(e);
      if (app && !busy()) return;
      e.preventDefault();
      if (app || safari || pinch) return;
      const unit =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? sheet.view.h : 1;
      if (e.ctrlKey || e.metaKey) {
        const z = sheet.camera.z * Math.exp(-e.deltaY * unit * 0.01);
        sheet.move(zoomAt(sheet.camera, z, point(e)));
      } else pan(-e.deltaX * unit, -e.deltaY * unit);
    },
    { passive: false, signal },
  );

  // R6: Safari can also send pointer or wheel events for the same pinch.
  type Gesture = MouseEvent & { scale: number };
  vp.addEventListener(
    "gesturestart",
    (e) => {
      if (sheet.expanded) return;
      const app = inApp(e);
      if (app && !busy()) return;
      e.preventDefault();
      if (app || fingers.size) return;
      sheet.press(vp);
      safari = { camera: sheet.camera, center: point(e as Gesture) };
    },
    options,
  );
  vp.addEventListener(
    "gesturechange",
    (e) => {
      if (!safari) return;
      e.preventDefault();
      const g = e as Gesture;
      const { camera, center } = safari;
      sheet.move(zoomAt(camera, camera.z * g.scale, center, point(g)));
    },
    options,
  );
  vp.addEventListener(
    "gestureend",
    (e) => {
      if (!safari) return;
      e.preventDefault();
      clear();
    },
    options,
  );

  function zoom(factor: number) {
    const { w, h } = sheet.view;
    sheet.move(
      zoomAt(sheet.camera, sheet.camera.z * factor, { x: w / 2, y: h / 2 }),
    );
  }
  document
    .getElementById("zIn")!
    .addEventListener("click", () => zoom(1.25), options);
  document
    .getElementById("zOut")!
    .addEventListener("click", () => zoom(1 / 1.25), options);
  document
    .getElementById("zFit")!
    .addEventListener("click", sheet.fit, options);

  // R10: map arrows move 120 sheet px. Sheet arrows move 64 screen px.
  const step = () =>
    document.activeElement?.id === "mini" ? 120 * sheet.camera.z : 64;
  const keys: Record<string, () => void> = {
    ArrowLeft: () => pan(step(), 0),
    ArrowRight: () => pan(-step(), 0),
    ArrowUp: () => pan(0, step()),
    ArrowDown: () => pan(0, -step()),
    PageUp: () => pan(0, sheet.view.h),
    PageDown: () => pan(0, -sheet.view.h),
    "+": () => zoom(1.25),
    "-": () => zoom(1 / 1.25),
    "−": () => zoom(1 / 1.25),
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (sheet.expanded || inApp(e)) return;
      if (!Object.hasOwn(keys, e.key)) return;
      if (
        e.target instanceof Element &&
        e.target.closest(".rail, input, textarea, select, [contenteditable]")
      )
        return;
      e.preventDefault();
      keys[e.key]();
    },
    options,
  );
  return clear;
}
