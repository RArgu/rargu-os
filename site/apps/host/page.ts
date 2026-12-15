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
import { menuBar } from "./menubar";
import { h } from "../ui/dom";
import { errorMessage } from "../lib/open";

function windows(
  area: HTMLElement,
  signal: AbortSignal,
  end: () => void,
): OS["ui"]["createWindow"] {
  const root = h("div", { class: "host-root" });
  area.append(root);
  const callbacks: (() => boolean | void)[] = [];
  const win: AppWindow = {
    root,
    setMenu: menuBar(area),
    setTitle(title) {
      document.title = title;
    },
    onClose: (cb) => void callbacks.push(cb),
    close() {
      if (signal.aborted || callbacks.some((cb) => cb() === false)) return;
      end();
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
    fit();
    window.addEventListener("resize", fit, { signal });
    const { get, subscribe } = startStyles(signal);
    const area = h("main");
    document.body.append(area);
    const createWindow = windows(area, signal, () => {
      life.abort();
      // Let the browser handle a Save click before navigating away.
      setTimeout(() => location.reload());
    });
    const ask = dialogs(app.name);
    const { fs, ui } = files(area, ask, themes);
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
          if (document.activeElement instanceof HTMLElement)
            document.activeElement.blur();
        },
      },
      log: (level, ...args) => console[level](`[${app.id}]`, ...args),
    };
    await main(os);
    if (!signal.aborted) html.dataset.state = "ready";
  } catch (err) {
    life.abort();
    html.dataset.error = errorMessage(err);
    html.dataset.state = "failed";
    document.body.replaceChildren(
      h("p", {
        attrs: { role: "alert" },
        text: "Could not start: " + html.dataset.error,
      }),
    );
  }
}
