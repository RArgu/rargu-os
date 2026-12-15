import { toScreen } from "../camera.ts";
import type { Sheet } from "../gestures.ts";
import type { Win } from "../windows.ts";

export interface Demo {
  // 018 R3: resolve after the first usable frame, including image decode.
  mount(area: HTMLElement, ctx: Pick<Sheet, "stop">): Promise<void>;
  show(seen: boolean): void;
  unmount(): void;
}

function asset(path: string, retry: number) {
  const url = new URL(path, location.href);
  if (url.origin !== location.origin) throw new Error("External demo asset");
  if (retry) url.searchParams.set("retry", String(retry));
  return url.href;
}

function stylesheet(link: HTMLLinkElement, href: string) {
  return new Promise<void>((resolve, reject) => {
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = reject;
    document.head.append(link);
  });
}

export function demos(
  boxes: Win[],
  sheet: Sheet,
  refreshControls: (win: Win) => void,
  signal: AbortSignal,
) {
  let loaded = false;
  let expanded: Win | undefined;
  const registry = new Map<string, () => void>();

  for (const win of boxes) {
    const { el } = win;
    const template = el.querySelector<HTMLTemplateElement>(
      ".demo-area > template",
    );
    const { js, css } = template?.dataset ?? {};
    if (!template || !js || !css) continue;
    const area = template.parentElement!;
    const bar = el.querySelector<HTMLTemplateElement>(".bar template");
    let demo: Demo | undefined;
    let seen = false;
    let focused = false;
    let tries = 0;

    const load = async () => {
      const retry = tries++;
      const link = document.createElement("link");
      const state = document.createElement("div");
      state.className = "demo-state";
      const message = document.createElement("span");
      message.setAttribute("role", "status");
      state.append(message);
      area.append(state);
      message.textContent = "Loading…";
      const body = template.content.firstElementChild!.cloneNode(
        true,
      ) as HTMLElement;
      const action = bar?.content.firstElementChild?.cloneNode(true);
      let module: Demo | undefined;
      try {
        // 018 R3.c: a failed module URL can stay in the browser's module map.
        const [entry] = await Promise.all([
          import(/* @vite-ignore */ asset(js, retry)) as Promise<Demo>,
          stylesheet(link, asset(css, retry)),
        ]);
        if (signal.aborted) return;
        module = entry;
        body.classList.add("demo-body");
        if (action) body.append(action);
        area.append(body);
        await entry.mount(body, { stop: sheet.stop });
        if (signal.aborted) return entry.unmount();
        entry.show(seen);
        if (action) bar!.before(action);
        state.remove();
        area.classList.add("demo-ready");
        demo = entry;
      } catch {
        module?.unmount();
        link.remove();
        body.remove();
        message.textContent = "Couldn’t load the demo.";
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Retry";
        button.addEventListener(
          "click",
          () => {
            if (document.activeElement === button)
              el.focus({ preventScroll: true });
            state.remove();
            void load();
          },
          { once: true, signal },
        );
        state.append(button);
      }
      refreshControls(win);
    };

    const start = () => {
      if (loaded && !tries) void load();
    };
    el.addEventListener(
      "focusin",
      () => {
        focused = true;
        start();
      },
      { once: true, signal },
    );
    signal.addEventListener("abort", () => demo?.unmount());

    registry.set(el.dataset.win!, () => {
      const {
        camera,
        view: { w, h },
      } = sheet;
      const { x, y } = toScreen(camera, win);
      const right = x + win.w * camera.z;
      const bottom = y + win.h * camera.z;
      // 018 Terms: positive overlap with the whole view, including the panel.
      const visible = x < w && y < h && right > 0 && bottom > 0;
      const near =
        x < 1.5 * w && y < 1.5 * h && right > -w / 2 && bottom > -h / 2;
      const next = !document.hidden && (expanded ? expanded === win : visible);
      if (next !== seen) {
        seen = next;
        demo?.show(seen);
      }
      if (near || focused || expanded === win) start();
    });
  }

  function check() {
    for (const update of registry.values()) update();
  }
  if (!registry.size) return;
  // R3.a: let every load listener finish before requesting a chunk.
  const activate = () => {
    if (signal.aborted) return;
    loaded = true;
    check();
  };
  window.addEventListener("load", () => setTimeout(activate), {
    once: true,
    signal,
  });
  document.addEventListener("visibilitychange", check, { signal });
  // 018 R6: sheet.expanded also covers a pending View Transition callback.
  for (const win of boxes) {
    win.el.addEventListener(
      "toggle",
      () => {
        expanded = boxes.find(({ el }) => el.hasAttribute("popover"));
        if (!expanded) refreshControls(win);
        check();
      },
      { signal },
    );
  }
  return check;
}
