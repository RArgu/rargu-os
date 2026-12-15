import type { AppMessage, SheetMessage } from "../../app-entries";
import { startStyles, themes } from "./styles";
import type {
  ChildOptions,
  ChildWindow,
  Manifest,
  OS,
  Window as AppWindow,
} from "./os";
import { childWindow, dialogs } from "./dialogs";
import { files } from "./files";
import { input } from "./input";
import { menuBar } from "./menubar";
import { h } from "../ui/dom";
import { errorMessage } from "../lib/open";

const embedded = window.parent !== window && !!window.frameElement;

function post(message: AppMessage) {
  if (embedded) window.parent.postMessage(message, location.origin);
}

function windows(
  area: HTMLElement,
  signal: AbortSignal,
  end: (saved?: boolean) => void,
): OS["ui"]["createWindow"] {
  const root = h("div", { class: "host-root" });
  area.append(root);
  const callbacks: (() => boolean | void)[] = [];
  const win: AppWindow = {
    root,
    setMenu: menuBar(area, signal),
    setTitle(title) {
      document.title = title;
      post({ type: "title", title });
    },
    onClose: (cb) => void callbacks.push(cb),
    close(saved) {
      if (signal.aborted || callbacks.some((cb) => cb() === false)) return;
      end(saved);
    },
    onFocus(cb) {
      window.addEventListener("blur", () => cb(false), { signal });
      window.addEventListener(
        "focus",
        () => {
          if (
            !document.querySelector("dialog[open]") &&
            !document.activeElement?.closest(".menubar, .menu, .host-dl")
          )
            cb(true);
        },
        { signal },
      );
    },
    onResize(cb) {
      const observer = new ResizeObserver(([entry]) =>
        cb(entry.contentRect.width, entry.contentRect.height),
      );
      observer.observe(root);
      signal.addEventListener("abort", () => observer.disconnect());
    },
  };
  function createWindow(opts: ChildOptions): ChildWindow;
  function createWindow(opts: { title: string }): AppWindow;
  function createWindow(opts: { title: string } | ChildOptions) {
    return "modal" in opts ? childWindow(opts) : win;
  }
  return createWindow;
}

export async function start(
  app: Manifest,
  width: number,
  height: number,
  main: (os: OS) => Promise<void>,
) {
  const html = document.documentElement;
  const life = new AbortController();
  const { signal } = life;
  const fit = () => {
    const scale = Math.min(1, (html.clientWidth || innerWidth) / width);
    html.style.setProperty("--scale", String(scale));
    html.style.setProperty("--min-height", height * scale + "px");
  };
  try {
    html.dataset.state = "starting";
    // A module script can run even if a page stylesheet failed.
    for (const link of document.querySelectorAll<HTMLLinkElement>(
      'link[rel~="stylesheet"]',
    ))
      if (!link.sheet?.cssRules.length)
        throw new Error("Stylesheet did not load.");
    fit();
    window.addEventListener("resize", fit, { signal });
    // Frames wait for the sheet's first visibility message after Ready.
    let inView = !embedded;
    const visibility = () => {
      const seen = String(inView && !document.hidden);
      if (html.dataset.seen === seen) return;
      html.dataset.seen = seen;
      document.dispatchEvent(new Event("seenchange"));
    };
    visibility();
    document.addEventListener("visibilitychange", visibility, { signal });
    const { get, subscribe } = startStyles(signal);
    const area = h("main");
    // Ignore focus() calls in main until the sheet decides who gets focus.
    area.inert = embedded;
    document.body.append(area);
    const ask = dialogs(app.name);
    const { fs, ui, lastSave } = files(area, ask, themes);
    const createWindow = windows(area, signal, (saved) => {
      life.abort();
      // Read it now: an export can write another file before the timer.
      const file = saved ? lastSave() : undefined;
      // Let the browser handle a Save click before leaving this page.
      setTimeout(() => {
        if (embedded) post({ type: "closed", file });
        else location.reload();
      });
    });
    if (embedded) {
      input(post, signal);
      // A Tab from the sheet sends no key here, so blur ends it too.
      for (const type of ["keydown", "blur"])
        window.addEventListener(type, () => html.classList.remove("quiet"), {
          capture: true,
          signal,
        });
      window.addEventListener(
        "message",
        ({ source, origin, data }: MessageEvent<SheetMessage>) => {
          if (source !== window.parent || origin !== location.origin) return;
          if (data?.type === "seen" && typeof data.seen === "boolean") {
            inView = data.seen;
            visibility();
          }
          if (
            data?.type === "focus" &&
            !document.querySelector("dialog[open]")
          ) {
            // A start by pointer shows no focus ring until the first key.
            html.classList.toggle("quiet", data.pointer === true);
            area
              .querySelector<HTMLElement>("[data-app-focus]")
              ?.focus({ preventScroll: true });
          }
        },
        { signal },
      );
    }
    const os: OS = {
      pid: 1,
      app,
      argv: [],
      env: { DISPLAY: "sheet", DISPLAY_POLICY: "desktop" },
      fs,
      proc: {
        onSignal(cb) {
          signal.addEventListener("abort", async () => {
            try {
              await cb("terminate");
            } catch (err) {
              console.warn(app.id, err);
            }
          });
        },
      },
      bus: { subscribe },
      sys: {
        theme: { get },
        openExternal(url) {
          if (/^https?:\/\//i.test(url))
            window.open(url, "_blank", "noopener,noreferrer");
        },
      },
      ui: {
        ...ask,
        ...ui,
        createWindow,
        notify: (message) => console.info(`[${app.id}]`, message),
        leave() {
          if (embedded) post({ type: "leave" });
          else if (document.activeElement instanceof HTMLElement)
            document.activeElement.blur();
        },
      },
      log: (level, ...args) => console[level](`[${app.id}]`, ...args),
    };
    await main(os);
    if (signal.aborted) return;
    area.inert = false;
    html.dataset.state = "ready";
    post({ type: "ready" });
  } catch (err) {
    life.abort();
    html.dataset.error = errorMessage(err);
    html.dataset.state = "failed";
    post({ type: "failed" });
    document.body.replaceChildren(
      h("p", {
        attrs: { role: "alert" },
        text: "Could not start: " + html.dataset.error,
      }),
    );
  }
}
