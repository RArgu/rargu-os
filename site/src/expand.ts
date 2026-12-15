import type { Sheet } from "./gestures.ts";
import type { Win } from "./windows.ts";

declare class CloseWatcher extends EventTarget {
  destroy(): void;
}

// R14.e: include the controls of a same-origin live area in the dialog's order.
function stops(root: ParentNode): HTMLElement[] {
  const controls = root.querySelectorAll<HTMLElement>(
    "button, a[href], input, select, textarea, iframe, [tabindex], [contenteditable]",
  );
  return [...controls].flatMap((el) => {
    if (
      el.tabIndex < 0 ||
      el.matches(":disabled") ||
      el.closest("[inert]") ||
      !el.getClientRects().length ||
      getComputedStyle(el).visibility === "hidden"
    )
      return [];
    if (el instanceof HTMLIFrameElement && el.contentDocument)
      return stops(el.contentDocument);
    return [el];
  });
}

export function expand(
  boxes: Win[],
  sheet: Sheet,
  stopInput: () => void,
  reduce: MediaQueryList,
  signal: AbortSignal,
  reveal: (win: Win, reason: "move") => void,
) {
  if (!HTMLElement.prototype.showPopover) return;
  // R14: neither #world nor #vp can be inert, even in the top layer.
  const peers = document.querySelectorAll<HTMLElement>(
    "[data-win], .titleblock, #card, .mapbox",
  );
  let moving: { el: HTMLElement; transition: ViewTransition } | undefined;
  reduce.addEventListener(
    "change",
    () => {
      if (reduce.matches) moving?.transition.skipTransition();
    },
    { signal },
  );

  function change(el: HTMLElement, update: () => void) {
    if (moving) {
      // R14.e: invalidate even a pending opening callback before Restore.
      moving.transition.skipTransition();
      moving.el.classList.remove("resizing");
      moving = undefined;
      update();
      return;
    }
    if (reduce.matches || !document.startViewTransition) return update();
    el.classList.add("resizing");
    const transition = document.startViewTransition(() => {
      if (moving?.transition === transition) update();
    });
    moving = { el, transition };
    transition.ready.catch(() => {}); // skipTransition rejects ready before capture.
    transition.finished.then(() => {
      if (moving?.transition !== transition) return;
      el.classList.remove("resizing");
      moving = undefined;
    });
  }

  let restore: (() => void) | undefined;
  for (const win of boxes) {
    const { el } = win;
    const button = el.querySelector<HTMLButtonElement>(".expand")!;
    const label = button.getAttribute("aria-label")!;
    button.hidden = false;

    const show = (open: boolean) => {
      for (const peer of peers) if (peer !== el) peer.inert = open;
      el.setAttribute("role", open ? "dialog" : "region");
      el.tabIndex = open ? -1 : 0;
      if (open) {
        el.setAttribute("aria-modal", "true");
        el.popover = "manual";
        el.showPopover();
      } else {
        // Firefox drops the queued close toggle if we remove popover immediately.
        if (el.matches(":popover-open")) {
          el.addEventListener(
            "toggle",
            () => {
              if (!el.matches(":popover-open")) el.removeAttribute("popover");
            },
            { once: true },
          );
          el.hidePopover();
        }
        el.removeAttribute("aria-modal");
      }
      button.setAttribute(
        "aria-label",
        open ? label.replace("Expand", "Restore") : label,
      );
      button.focus({ preventScroll: true });
      if (!open) {
        sheet.expanded = false;
        restore = undefined;
      }
    };

    button.addEventListener(
      "click",
      () => {
        if (restore) return restore();
        stopInput();
        const { x, y, z } = sheet.camera;
        sheet.expanded = true;
        const keys = new AbortController();
        const watcher =
          typeof CloseWatcher === "function" ? new CloseWatcher() : undefined;
        restore = () => {
          if (keys.signal.aborted) return;
          keys.abort();
          watcher?.destroy();
          change(el, () => {
            show(false);
            // R2-3: a resize can replace the start camera while expanded.
            const next = sheet.camera;
            if (next.x !== x || next.y !== y || next.z !== z)
              reveal(win, "move");
          });
        };
        watcher?.addEventListener("close", restore);
        const key = (e: KeyboardEvent) => {
          if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
          if (
            e.key === "Escape" &&
            (!watcher || e.currentTarget !== document)
          ) {
            e.preventDefault();
            restore?.();
          }
          if (e.key !== "Tab") return;
          e.preventDefault();
          const all = stops(el);
          const i = all.indexOf(e.target as HTMLElement);
          const next = e.shiftKey
            ? i <= 0
              ? all.length - 1
              : i - 1
            : (i + 1) % all.length;
          all[next]?.focus();
        };
        document.addEventListener("keydown", key, { signal: keys.signal });
        for (const frame of el.querySelectorAll("iframe"))
          frame.contentDocument?.addEventListener("keydown", key, {
            signal: keys.signal,
          });
        change(el, () => show(true));
      },
      { signal },
    );
  }
}
