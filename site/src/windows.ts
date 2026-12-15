import { fit, toScreen, toSheet, type Box, type Point } from "./camera.ts";
import { tapLimit, type Sheet } from "./gestures.ts";
import { inApp } from "./live.ts";

// R7: read the generated home data once. Fit and drag share the current boxes.
export function windowBoxes(world: HTMLElement) {
  return [...world.querySelectorAll<HTMLElement>("[data-win]")].map((el) => {
    const px = (name: string) => parseFloat(el.style.getPropertyValue(name));
    const home = { x: px("--x"), y: px("--y"), w: px("--w"), h: px("--h") };
    const button = document.querySelector<HTMLButtonElement>(
      `[data-go="${el.dataset.win}"]`,
    )!;
    return {
      el,
      button,
      controls: new Map<Element, Box>(),
      tool: button.classList.contains("app"),
      home,
      ...home,
    };
  });
}

export type Win = ReturnType<typeof windowBoxes>[number];

const steps: Record<string, [number, number]> = {
  ArrowLeft: [-24, 0],
  ArrowRight: [24, 0],
  ArrowUp: [0, -24],
  ArrowDown: [0, 24],
};

// R9: signed depth in the free view's 56 screen px edge zone.
function depth(p: number, start: number, size: number) {
  const d = Math.max(0, p - start - size + 56) - Math.max(0, start + 56 - p);
  return Math.max(-56, Math.min(56, d));
}

export function windows(boxes: Win[], sheet: Sheet, signal: AbortSignal) {
  const dirty = new Map<Win, Point>();
  let top = 0;
  let held:
    | {
        win: Win;
        grab: Point;
        start: Point;
        pointer: Point;
        moved?: boolean;
        last?: number;
      }
    | undefined;

  function place(win: Win, x: number, y: number) {
    if (win.x === x && win.y === y) return;
    // Go/no-go 1: two moves can cancel before the next frame.
    const painted = dirty.get(win);
    if (!painted) dirty.set(win, { x: win.x, y: win.y });
    else if (painted.x === x && painted.y === y) dirty.delete(win);
    win.x = x;
    win.y = y;
    sheet.schedule();
  }

  function front(win: Win) {
    win.el.style.zIndex = String(++top);
  }

  // 018 R9: a control added after the last resize is measured here, on a keyboard path, never during a move.
  function controlBox(win: Win, el: Element | null) {
    let box = el ? win.controls.get(el) : undefined;
    if (
      !box &&
      el &&
      el !== win.el &&
      win.el.contains(el) &&
      !win.el.hasAttribute("aria-modal")
    ) {
      const outer = win.el.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const scale = win.w / outer.width;
      box = {
        x: (r.x - outer.x) * scale,
        y: (r.y - outer.y) * scale,
        w: r.width * scale,
        h: r.height * scale,
      };
      win.controls.set(el, box);
    }
    return box;
  }

  // R2-2: only the focused control needs to clear the map during a keyboard move.
  function focusCovered(win: Win, p: Point, z: number) {
    const map = sheet.view.mapbox;
    const control = controlBox(win, document.activeElement);
    const x = p.x + (control?.x ?? win.w / 2) * z;
    const y = p.y + (control?.y ?? win.h / 2) * z;
    return (
      x < map.right &&
      y < map.bottom &&
      x + (control?.w ?? 0) * z > map.left &&
      y + (control?.h ?? 0) * z > map.top
    );
  }

  function reveal(win: Win, reason: "focus" | "move" | "navigate") {
    sheet.stop();
    const { free, mapbox } = sheet.view;
    const { z } = sheet.camera;
    const p = toScreen(sheet.camera, win);
    const target = {
      x: free.x + 6,
      y: free.y + 6,
      w: free.w - 12,
      h: free.h - 12,
    };
    // R17: a keyboard step can use the focus margin without moving the camera.
    const { x, y, w, h } = reason === "move" ? free : target;
    const covered = (x: number, y: number, z: number) =>
      x + win.w * z > mapbox.left && y + win.h * z > mapbox.top;
    if (
      reason === "navigate" ||
      p.x < x ||
      p.y < y ||
      p.x + win.w * z > x + w ||
      p.y + win.h * z > y + h ||
      (reason === "move" ? focusCovered(win, p, z) : covered(p.x, p.y, z))
    ) {
      const max = reason === "navigate" ? 1 : z;
      const next = fit(win, target, max);
      const start = toScreen(next, win);
      sheet.move(
        covered(start.x, start.y, next.z)
          ? fit(win, { ...target, h: mapbox.top - target.y - 6 }, max)
          : next,
      );
    }
  }

  for (const win of boxes) {
    const { el, home } = win;
    const reset = () => place(win, home.x, home.y);
    el.addEventListener(
      "focusin",
      () => {
        if (sheet.expanded) return; // R14: also covers focus returning to Expand.
        front(win);
        // R17: pointer focus must not move a button out from under a press.
        if (!el.matches(":active")) reveal(win, "focus");
      },
      { signal },
    );
    el.querySelector<HTMLButtonElement>(".home")!.addEventListener(
      "click",
      (e) => {
        reset();
        if (!e.detail && document.activeElement === e.currentTarget)
          reveal(win, "move");
      },
      { signal },
    );
    el.querySelector(".bar")!.addEventListener(
      "dblclick",
      (e) => {
        if (!sheet.expanded && !(e.target as Element).closest("button"))
          reset();
      },
      { signal },
    );
    el.addEventListener(
      "keydown",
      (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (sheet.expanded || inApp(e)) return;
        if (e.altKey && Object.hasOwn(steps, e.key)) {
          const [dx, dy] = steps[e.key];
          place(win, win.x + dx, win.y + dy);
        } else if (!e.altKey && e.key === "Home") reset();
        else return;
        reveal(win, "move");
        e.preventDefault();
      },
      { signal },
    );
  }

  function follow() {
    if (!held) return;
    const { win, pointer, grab } = held;
    const p = toSheet(sheet.camera, pointer);
    place(win, p.x - grab.x, p.y - grab.y);
  }

  function render(now: number) {
    if (held) {
      const { free } = sheet.view;
      const dx = depth(held.pointer.x, free.x, free.w);
      const dy = depth(held.pointer.y, free.y, free.h);
      // R9, R13: a still press in the edge zone must not scroll (review finding 1).
      if (held.moved && (dx || dy)) {
        const { x, y, z } = sheet.camera;
        const dt = Math.min(50, now - (held.last ?? now)) / 1000;
        held.last = now;
        sheet.move({ x: x - dx * 21 * dt, y: y - dy * 21 * dt, z });
      } else held.last = undefined;
      follow();
    }
    if (!dirty.size) return false;
    for (const { el, x, y } of dirty.keys())
      el.style.translate = `${x}px ${y}px`;
    dirty.clear();
    return true;
  }

  return {
    render,
    reveal,
    go(win: Win) {
      reveal(win, "navigate");
      if (document.activeElement === win.el) front(win);
      else win.el.focus({ preventScroll: true });
    },
    reset() {
      for (const win of boxes) place(win, win.home.x, win.home.y);
    },
    press(target: Element) {
      const el = target.closest("[data-win]");
      const win = boxes.find((w) => w.el === el);
      if (win) front(win);
      return win;
    },
    hold(win: Win, pointer: Point) {
      const p = toSheet(sheet.camera, pointer);
      held = {
        win,
        grab: { x: p.x - win.x, y: p.y - win.y },
        start: pointer,
        pointer,
      };
      win.el.classList.add("held");
    },
    drag(pointer: Point) {
      if (!held) return;
      held.moved ||=
        Math.hypot(pointer.x - held.start.x, pointer.y - held.start.y) >=
        tapLimit;
      held.pointer = pointer;
      sheet.schedule();
    },
    release() {
      if (!held) return;
      // R9: a fast release may arrive before the last move's frame.
      follow();
      held.win.el.classList.remove("held");
      held = undefined;
    },
  };
}
