import type { Sheet } from "./gestures.ts";
import type { Win } from "./windows.ts";

// R13: the sheet owns the cover. The app owns everything under it.
export function inApp(e: Event) {
  const target = e.target;
  return (
    target instanceof Element &&
    !!target.closest("[data-live]") &&
    !target.closest(".cover")
  );
}

export function liveAreas(boxes: Win[], sheet: Sheet, signal: AbortSignal) {
  if (!matchMedia("(pointer: coarse)").matches) return;
  const options = { signal };
  let deactivate: (() => void) | undefined;

  function leave() {
    deactivate?.();
    deactivate = undefined;
  }

  function escape(e: KeyboardEvent) {
    if (e.key === "Escape" && !e.defaultPrevented) leave();
  }

  for (const win of boxes) {
    const areas = win.el.querySelectorAll("[data-live]");
    if (!areas.length) continue;
    const contents = win.el.querySelectorAll("[data-live] > :not([inert])");
    const done = document.createElement("button");
    done.type = "button";
    done.textContent = "Done";
    done.className = "done";
    done.addEventListener("click", leave, options);
    win.el.querySelector(".bar")!.append(done);

    const setActive = (on: boolean) => {
      win.el.classList.toggle("active", on);
      for (const child of contents) child.toggleAttribute("inert", !on);
    };

    const activate = () => {
      leave();
      setActive(true);
      deactivate = () => setActive(false);
      // R13.b: fit the width even when the window is taller than the view.
      const { free } = sheet.view;
      const z = Math.min(1, free.w / win.w);
      sheet.move({
        x: free.x + (free.w - win.w * z) / 2 - win.x * z,
        y: free.y + 16 - win.y * z,
        z,
      });
    };

    for (const area of areas) {
      const cover = document.createElement("button");
      cover.type = "button";
      cover.className = "cover";
      const label = document.createElement("span");
      label.textContent = "Tap to use";
      cover.append(label);
      cover.addEventListener("click", activate, options);
      area.prepend(cover);
      // R13.c: key events in a same-origin frame do not bubble to the sheet.
      for (const frame of area.querySelectorAll("iframe")) {
        const listen = () =>
          frame.contentDocument?.addEventListener("keydown", escape, options);
        frame.addEventListener("load", listen, options);
        listen();
      }
    }
    setActive(false);
  }
  window.addEventListener("keydown", escape, options);
  return {
    get active() {
      return !!deactivate;
    },
    leave,
  };
}
