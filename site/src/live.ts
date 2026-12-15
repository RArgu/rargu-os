import { zoomAt } from "./camera.ts";
import { stops } from "./expand.ts";
import type { Sheet } from "./gestures.ts";
import { appMessage } from "./messages.ts";
import type { Win, windows } from "./windows.ts";

// R13: the sheet owns the cover. The app owns everything under it.
export function inApp(e: Event) {
  const target = e.target;
  return (
    target instanceof Element &&
    !!target.closest("[data-live], [data-app].demo-ready") &&
    !target.closest(".cover")
  );
}

// Like Writer, skip the window's children on the first forward Tab after Esc.
function leaveWindow(win: Win) {
  const { el } = win;
  el.focus({ preventScroll: true });
  const armed = new AbortController();
  el.addEventListener("blur", () => armed.abort(), { once: true });
  el.addEventListener(
    "keydown",
    (e) => {
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      armed.abort();
      if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey)
        return;
      const next = el.nextElementSibling;
      e.preventDefault();
      (next instanceof HTMLElement && next.hasAttribute("data-win")
        ? next
        : document.getElementById("zOut")!
      ).focus({ preventScroll: true });
    },
    { signal: armed.signal },
  );
}

export function liveAreas(
  boxes: Win[],
  sheet: Sheet,
  wins: ReturnType<typeof windows>,
  restore: (() => void) | undefined,
  signal: AbortSignal,
) {
  const touch = matchMedia("(pointer: coarse)").matches;
  const options = { signal };
  let active: Win | undefined;
  // A removed frame cannot keep the sheet locked.
  const pressed = () => document.querySelector("iframe.pressed");

  function release() {
    pressed()?.classList.remove("pressed");
  }
  window.addEventListener("blur", release, options);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) release();
    },
    options,
  );
  // Include the map, panel and native clicks from another pointer.
  for (const type of ["pointerdown", "click", "wheel", "gesturestart"])
    window.addEventListener(
      type,
      (e) => {
        if (!pressed() || (type === "click" && !(e as MouseEvent).detail))
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      { capture: true, passive: false, signal },
    );

  function setActive(win: Win, on: boolean) {
    win.el.classList.toggle("active", on);
    for (const child of win.el.querySelectorAll(
      "[data-live] > :not(.cover), [data-app].demo-ready > iframe",
    ))
      child.toggleAttribute("inert", !on);
  }
  function leave(win = active) {
    if (!win || active !== win) return;
    const focus = win.el.contains(document.activeElement);
    setActive(win, false);
    active = undefined;
    if (focus)
      win.el
        .querySelector<HTMLButtonElement>(".cover")
        ?.focus({ preventScroll: true });
  }
  function activate(win: Win, fit = false) {
    if (!touch) return;
    leave();
    active = win;
    setActive(win, true);
    if (!fit || sheet.expanded) return;
    // R13.b: fit the width even when the window is taller than the view.
    const { free } = sheet.view;
    const z = Math.min(1, free.w / win.w);
    sheet.move({
      x: free.x + (free.w - win.w * z) / 2 - win.x * z,
      y: free.y + 16 - win.y * z,
      z,
    });
  }

  for (const win of boxes) {
    const areas = win.el.querySelectorAll("[data-live], [data-app]");
    if (!areas.length) continue;
    window.addEventListener(
      "message",
      (event) => {
        const frame = win.el.querySelector<HTMLIFrameElement>(
          "[data-live] iframe, [data-app] iframe",
        );
        if (!frame) return;
        const data = appMessage(event, frame.contentWindow);
        if (!data) return;
        if (data.type === "release") {
          frame.classList.remove("pressed");
          return;
        }
        if (
          frame.inert ||
          win.el.inert ||
          document.querySelector("#vp.panning")
        )
          return;
        switch (data.type) {
          case "press":
            if (pressed()) return;
            sheet.stop();
            wins.press(frame);
            frame.classList.add("pressed");
            break;
          case "leave":
            if (sheet.expanded) restore?.();
            else if (touch) leave(win);
            else if (win.el.dataset.win === "notes" || data.tab)
              leaveWindow(win);
            break;
          case "zoom": {
            const owner = pressed();
            if (sheet.expanded || (owner && owner !== frame)) return;
            const box = frame.getBoundingClientRect();
            if (!box.width || !box.height) return;
            sheet.move(
              zoomAt(sheet.camera, sheet.camera.z * data.factor, {
                x: box.left + (data.x * box.width) / frame.clientWidth,
                y: box.top + (data.y * box.height) / frame.clientHeight,
              }),
            );
          }
        }
      },
      options,
    );
    if (!touch) continue;
    const done = document.createElement("button");
    done.type = "button";
    done.textContent = "Done";
    done.className = "done";
    done.addEventListener("click", () => leave(win), options);
    win.el.querySelector(".bar")!.append(done);

    for (const area of areas) {
      const cover = document.createElement("button");
      cover.type = "button";
      cover.className = "cover";
      const label = document.createElement("span");
      label.textContent = "Tap to use";
      cover.append(label);
      cover.addEventListener("click", () => activate(win, true), options);
      area.prepend(cover);
    }
    setActive(win, false);
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && !sheet.expanded) leave();
      // Native Tab can enter an offscreen frame without a parent focusin.
      if (e.key === "Tab")
        requestAnimationFrame(() => {
          const el = document.activeElement;
          if (!(el instanceof HTMLIFrameElement)) return;
          // R11: Firefox stops on the frame's body, with no visible focus.
          const doc = el.contentDocument;
          if (doc?.activeElement === doc?.body)
            stops(doc!)
              .at(e.shiftKey ? -1 : 0)
              ?.focus();
          if (sheet.expanded) return;
          const win = wins.press(el);
          if (win) wins.reveal(win, "focus");
        });
    },
    options,
  );
  return {
    touch,
    get active() {
      return active;
    },
    activate,
    leave,
  };
}
