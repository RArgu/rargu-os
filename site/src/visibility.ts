import { toScreen } from "./camera.ts";
import type { Sheet } from "./gestures.ts";
import type { Win } from "./windows.ts";

export function visibility(boxes: Win[], sheet: Sheet, signal: AbortSignal) {
  let expanded: Win | undefined;
  const updates = new Map<Win, (seen: boolean, near: boolean) => void>();

  function check() {
    const {
      camera,
      view: { w, h },
    } = sheet;
    for (const [win, update] of updates) {
      const { x, y } = toScreen(camera, win);
      const right = x + win.w * camera.z;
      const bottom = y + win.h * camera.z;
      // 018 Terms: positive overlap with the whole view, including the panel.
      const visible = x < w && y < h && right > 0 && bottom > 0;
      const near =
        x < 1.5 * w && y < 1.5 * h && right > -w / 2 && bottom > -h / 2;
      const seen = !document.hidden && (expanded ? expanded === win : visible);
      update(seen, near || expanded === win);
    }
  }

  document.addEventListener("visibilitychange", check, { signal });
  // 018 R6: sheet.expanded also covers a pending View Transition callback.
  for (const win of boxes) {
    win.el.addEventListener(
      "toggle",
      () => {
        expanded = boxes.find(({ el }) => el.matches(":popover-open"));
        if (!expanded) win.controls.clear();
        check();
      },
      { signal },
    );
  }
  return { updates, check };
}
