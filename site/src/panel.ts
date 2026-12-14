import { toSheet } from "./camera.ts";
import type { Sheet } from "./gestures.ts";
import type { Win } from "./windows.ts";

export function panel(
  card: HTMLElement,
  boxes: Win[],
  sheet: Sheet,
  navigate: (win?: Win) => void,
  signal: AbortSignal,
) {
  const options = { signal };
  const toggle = card.querySelector<HTMLButtonElement>(".railtoggle")!;
  const open = () => card.classList.contains("open");
  function fold(expanded: boolean) {
    card.classList.toggle("open", expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? "close ▴" : "about ▾";
  }
  function close() {
    if (!open()) return;
    fold(false);
    toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", () => fold(!open()), options);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") close();
    },
    options,
  );
  document.addEventListener(
    "focusin",
    (e) => {
      if (open() && !card.contains(e.target as Node)) fold(false);
    },
    options,
  );
  for (const win of boxes)
    win.button.addEventListener(
      "click",
      () => {
        if (open()) fold(false);
        navigate(win);
      },
      options,
    );
  card.querySelector("#reset")!.addEventListener(
    "click",
    () => {
      close();
      navigate();
    },
    options,
  );

  const projects = boxes.filter((win) => !win.tool);
  let current: Win | undefined;
  return function mark() {
    const { w, h } = sheet.view;
    const center = toSheet(sheet.camera, { x: w / 2, y: h / 2 });
    let nearest = projects[0];
    let best = Infinity;
    for (const win of projects) {
      const distance = Math.hypot(
        win.x + win.w / 2 - center.x,
        win.y + win.h / 2 - center.y,
      );
      if (distance < best) {
        best = distance;
        nearest = win;
      }
    }
    if (nearest === current) return;
    current?.button.removeAttribute("aria-current");
    current = nearest;
    current.button.setAttribute("aria-current", "location");
  };
}
