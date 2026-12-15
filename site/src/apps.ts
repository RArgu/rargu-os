import type { liveAreas } from "./live.ts";
import { appMessage, type SheetMessage } from "./messages.ts";
import type { visibility } from "./visibility.ts";
import type { Win } from "./windows.ts";

export function apps(
  boxes: Win[],
  view: ReturnType<typeof visibility>,
  live: ReturnType<typeof liveAreas>,
  signal: AbortSignal,
) {
  let pending: Win | undefined;
  const cancelFocus = () => {
    pending = undefined;
  };
  document.addEventListener("focusin", cancelFocus, { signal });
  window.addEventListener("blur", cancelFocus, { signal });
  // A window drag moves no camera and no focus.
  document.addEventListener(
    "pointermove",
    () => {
      if (pending && document.querySelector(".sheet-win.held")) cancelFocus();
    },
    { signal },
  );

  for (const win of boxes) {
    const { el } = win;
    const area = el.querySelector<HTMLElement>(".demo-area[data-app]");
    if (!area) continue;
    const name = area.dataset.app!;
    const title = el.querySelector(".bar .t")!;
    const original = title.textContent;
    const state = document.createElement("div");
    state.className = "demo-state app-state";
    const message = document.createElement("span");
    message.setAttribute("role", "status");
    const action = document.createElement("button");
    action.type = "button";
    state.append(message, action);
    area.append(state);
    let frame: HTMLIFrameElement | undefined;
    let link: HTMLAnchorElement | undefined;
    let timer = 0;
    let retry = 0;
    let ready = false;
    let seen: boolean | undefined;
    let pointer = false;

    const send = (data: SheetMessage) =>
      frame?.contentWindow?.postMessage(data, location.origin);
    const focus = () => {
      frame!.focus({ preventScroll: true });
      send({ type: "focus", pointer });
    };
    const show = (next: boolean) => {
      if (seen !== next) send({ type: "seen", seen: next });
      seen = next;
    };

    const reset = (failed = false) => {
      clearTimeout(timer);
      live.leave(win);
      frame?.remove();
      frame = undefined;
      ready = false;
      view.updates.delete(win);
      seen = undefined;
      title.textContent = original;
      area.classList.remove("demo-ready");
      message.textContent = failed ? `Couldn’t load ${name}.` : "";
      action.classList.toggle("start", !failed && live.touch);
      action.textContent = failed
        ? "Try again"
        : live.touch
          ? "Tap to start"
          : "Start";
      action.setAttribute(
        "aria-label",
        failed ? "Try again" : `${action.textContent} ${name}`,
      );
      action.hidden = false;
      win.controls.clear();
    };
    reset();

    const fail = () => {
      retry++;
      reset(true);
      if (pending === win) action.focus({ preventScroll: true });
    };
    const start = (fit = false) => {
      if (document.activeElement === action) el.focus({ preventScroll: true });
      live.activate(win, fit);
      if (ready) return focus();
      pending = win;
      if (frame) return;
      if (link) {
        URL.revokeObjectURL(link.href);
        link.remove();
        link = undefined;
      }
      action.hidden = true;
      message.textContent = "Loading…";
      win.controls.clear();
      const page = document.createElement("iframe");
      frame = page;
      page.title = name;
      page.className = "demo-body";
      page.inert = true;
      page.src = `/apps/${el.dataset.win}/` + (retry ? `?retry=${retry}` : "");
      // Even a 404 fires load. A working module marks the page before awaiting main.
      page.onload = () => {
        if (
          frame === page &&
          !page.contentDocument?.documentElement.dataset.state
        )
          fail();
      };
      timer = window.setTimeout(fail, 15_000);
      area.append(page);
    };
    action.addEventListener(
      "click",
      (e) => {
        pointer = !!e.detail;
        if (!frame) start(pointer && e.pointerType !== "mouse");
      },
      { signal },
    );
    if (win.tool)
      win.button.addEventListener(
        "click",
        (e) => {
          pointer = !!e.detail;
          start();
        },
        { signal },
      );

    window.addEventListener(
      "message",
      (event) => {
        if (!frame) return;
        const data = appMessage(event, frame.contentWindow);
        switch (data?.type) {
          case "title":
            title.textContent = data.title;
            break;
          case "ready":
            if (ready) return;
            clearTimeout(timer);
            ready = true;
            area.classList.add("demo-ready");
            frame.inert = live.touch && live.active !== win;
            win.controls.clear();
            // Quick tools can change the camera before the next animation frame.
            view.updates.set(win, show);
            view.check();
            if (pending === win && !frame.inert) focus();
            break;
          case "failed":
            fail();
            break;
          case "closed":
            reset();
            if (data.file) {
              const { name, bytes } = data.file;
              link = document.createElement("a");
              link.textContent = "Download " + name;
              link.download = name;
              link.href = URL.createObjectURL(new Blob([bytes as BlobPart]));
              state.append(link);
            }
            action.focus({ preventScroll: true });
        }
      },
      { signal },
    );
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      frame?.remove();
      state.remove();
      if (link) URL.revokeObjectURL(link.href);
    });
  }
  return cancelFocus;
}
