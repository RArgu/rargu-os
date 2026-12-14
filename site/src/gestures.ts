import { zoomAt, type Camera, type Point } from "./camera.ts";

interface Sheet {
  readonly camera: Camera;
  readonly view: { w: number; h: number };
  move(camera: Camera): void;
  stop(): void;
  fit(): void;
  flick(velocity: Point): void;
}

const point = (e: Pick<MouseEvent, "clientX" | "clientY">) => ({
  x: e.clientX,
  y: e.clientY,
});

export function gestures(vp: HTMLElement, sheet: Sheet, signal: AbortSignal) {
  const options = { signal };
  const fingers = new Map<number, Point>();
  const samples: PointerEvent[] = [];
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
    if (e.button !== 0 || fingers.size >= 2) return;
    const target = e.target as Element;
    if (!fingers.size) {
      // R9: T5 takes a first press on a bar here.
      if (target.closest(".bar, button, a")) return;
      if (e.pointerType === "mouse" && target.closest(".sheet-win")) return;
    } else if (e.pointerType !== "touch" || samples[0].pointerType !== "touch")
      return;

    vp.setPointerCapture(e.pointerId);
    sheet.stop();
    safari = undefined;
    fingers.set(e.pointerId, point(e));
    if (fingers.size === 2) {
      pinch = { ...pair(), camera: sheet.camera };
      return;
    }
    if (e.pointerType === "mouse") {
      e.preventDefault();
      vp.focus({ preventScroll: true });
    }
    vp.classList.add("panning");
    samples.push(e);
  }

  function move(e: PointerEvent) {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    fingers.set(e.pointerId, point(e));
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
    pinch = safari = undefined;
    samples.length = 0;
    vp.classList.remove("panning");
    for (const id of fingers.keys())
      if (vp.hasPointerCapture(id)) vp.releasePointerCapture(id);
    fingers.clear();
  }

  function end(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    if (e.type === "pointerup" && !pinch) {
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
  window.addEventListener("blur", clear, options);

  vp.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (safari || pinch) return;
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
      e.preventDefault();
      if (fingers.size) return;
      sheet.stop();
      safari = { camera: sheet.camera, center: point(e as Gesture) };
    },
    options,
  );
  vp.addEventListener(
    "gesturechange",
    (e) => {
      e.preventDefault();
      if (!safari) return;
      const g = e as Gesture;
      const { camera, center } = safari;
      sheet.move(zoomAt(camera, camera.z * g.scale, center, point(g)));
    },
    options,
  );
  vp.addEventListener(
    "gestureend",
    (e) => {
      e.preventDefault();
      safari = undefined;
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

  const keys: Record<string, () => void> = {
    ArrowLeft: () => pan(64, 0),
    ArrowRight: () => pan(-64, 0),
    ArrowUp: () => pan(0, 64),
    ArrowDown: () => pan(0, -64),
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
}
