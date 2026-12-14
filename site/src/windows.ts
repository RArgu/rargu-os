import { fit, toScreen, toSheet, type Point } from "./camera.ts";
import type { Sheet } from "./gestures.ts";

// R7: read the generated home data once. Fit and drag share the current boxes.
export function windowBoxes(world: HTMLElement) {
  return [...world.querySelectorAll<HTMLElement>("[data-win]")].map((el) => {
    const px = (name: string) => parseFloat(el.style.getPropertyValue(name));
    const home = { x: px("--x"), y: px("--y"), w: px("--w"), h: px("--h") };
    return { el, home, ...home };
  });
}

type Win = ReturnType<typeof windowBoxes>[number];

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
  const dirty = new Set<Win>();
  let top = 0;
  let held:
    { win: Win; grab: Point; pointer: Point; last?: number } | undefined;

  function place(win: Win, x: number, y: number) {
    win.x = x;
    win.y = y;
    dirty.add(win);
    sheet.schedule();
  }

  function front(win: Win) {
    win.el.style.zIndex = String(++top);
  }

  // R17: showing the whole region also reveals its controls without measuring them.
  function reveal(win: Win) {
    sheet.stop();
    const { free } = sheet.view;
    const { z } = sheet.camera;
    const p = toScreen(sheet.camera, win);
    const x = free.x + 6,
      y = free.y + 6;
    const w = free.w - 12,
      h = free.h - 12;
    if (
      p.x < x ||
      p.y < y ||
      p.x + win.w * z > x + w ||
      p.y + win.h * z > y + h
    )
      sheet.move(fit(win, { x, y, w, h }, z));
  }

  for (const win of boxes) {
    const { el, home } = win;
    const reset = () => place(win, home.x, home.y);
    el.addEventListener(
      "focusin",
      () => {
        front(win);
        // R17: pointer focus must not move a button out from under a press.
        if (!el.matches(":active")) reveal(win);
      },
      { signal },
    );
    el.querySelector(".home")!.addEventListener("click", reset, { signal });
    el.querySelector(".bar")!.addEventListener(
      "dblclick",
      (e) => {
        if (!(e.target as Element).closest("button")) reset();
      },
      { signal },
    );
    el.addEventListener(
      "keydown",
      (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.altKey && Object.hasOwn(steps, e.key)) {
          const [dx, dy] = steps[e.key];
          place(win, win.x + dx, win.y + dy);
        } else if (!e.altKey && e.key === "Home") reset();
        else return;
        e.preventDefault();
      },
      { signal },
    );
  }

  function follow() {
    if (!held) return;
    const { win, pointer, grab } = held;
    const p = toSheet(sheet.camera, pointer);
    win.x = p.x - grab.x;
    win.y = p.y - grab.y;
    dirty.add(win);
  }

  function render(now: number) {
    if (held) {
      const { free } = sheet.view;
      const dx = depth(held.pointer.x, free.x, free.w);
      const dy = depth(held.pointer.y, free.y, free.h);
      if (dx || dy) {
        const { x, y, z } = sheet.camera;
        const dt = Math.min(50, now - (held.last ?? now)) / 1000;
        held.last = now;
        sheet.move({ x: x - dx * 21 * dt, y: y - dy * 21 * dt, z });
      } else held.last = undefined;
      follow();
    }
    for (const { el, x, y } of dirty) el.style.translate = `${x}px ${y}px`;
    dirty.clear();
  }

  return {
    render,
    press(target: Element) {
      const el = target.closest("[data-win]");
      const win = boxes.find((w) => w.el === el);
      if (win) front(win);
      return win;
    },
    hold(win: Win, pointer: Point) {
      const p = toSheet(sheet.camera, pointer);
      held = { win, grab: { x: p.x - win.x, y: p.y - win.y }, pointer };
      win.el.classList.add("held");
      sheet.schedule();
    },
    drag(pointer: Point) {
      if (!held) return;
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
