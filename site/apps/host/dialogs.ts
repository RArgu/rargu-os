import { h } from "../ui/dom";
import { closeMenus } from "../ui/menu";
import { button } from "../ui/widgets";
import type { ChildOptions, ChildWindow, OS } from "./os";

let nextId = 1;

function show(title: string, content: HTMLElement, cancel: () => void) {
  closeMenus();
  const back = document.activeElement;
  const id = `host-panel-${nextId++}`;
  const close = h("button", {
    class: "host-panel-x",
    text: "×",
    attrs: { type: "button", "aria-label": "Close" },
    on: { click: cancel },
  });
  const dialog = h(
    "dialog",
    { attrs: { "aria-labelledby": id } },
    h(
      "div",
      { class: "host-panel" },
      h(
        "div",
        { class: "host-panel-bar" },
        h("span", { class: "host-panel-title", text: title, attrs: { id } }),
        close,
      ),
      h("div", { class: "host-panel-body" }, content),
    ),
  );
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    cancel();
  });
  // Clicking the backdrop keeps the current control focused.
  dialog.addEventListener("mousedown", (e) => {
    if (e.target === dialog) e.preventDefault();
  });
  document.body.append(dialog);
  dialog.showModal();
  return () => {
    // Not close(): in Chromium its own focus return leaves a text field focused but deaf to typing.
    dialog.remove();
    if (back instanceof HTMLElement && back.isConnected)
      back.focus({ preventScroll: true });
  };
}

export function childWindow(opts: ChildOptions): ChildWindow {
  const root = h("div", { class: "host-root host-child" });
  for (const key of ["width", "height", "minWidth", "minHeight"] as const) {
    const n = opts[key];
    if (n !== undefined) root.style[key] = n + "px";
  }
  const callbacks: (() => boolean | void)[] = [];
  const close = () => {
    if (!root.isConnected || callbacks.some((cb) => cb() === false)) return;
    remove();
  };
  const remove = show(opts.title, root, close);
  const initial = document.activeElement;
  // A child fills its own root immediately after createWindow returns.
  queueMicrotask(() => {
    if (root.isConnected && document.activeElement === initial)
      root
        .querySelector<HTMLElement>(
          "button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex='0']",
        )
        ?.focus();
  });
  return { root, close, onClose: (cb) => void callbacks.push(cb) };
}

export function dialogs(
  appName: string,
): Pick<OS["ui"], "alert" | "confirm" | "choose" | "prompt"> {
  function ask(
    message: string,
    labels: string[],
    title = appName,
    value?: string,
  ) {
    return new Promise<{ index: number; text?: string }>((resolve) => {
      const input =
        value === undefined
          ? null
          : h("input", {
              attrs: {
                type: "text",
                spellcheck: "false",
                "aria-label": message,
              },
            });
      const finish = (index: number) => {
        remove();
        resolve({ index, text: input?.value });
      };
      const buttons = labels.map((label, i) =>
        button(label, () => finish(i), { primary: i === 0 }),
      );
      const content = h(
        "div",
        { class: "host-root host-msg" },
        h(
          "div",
          { class: "dialog" },
          h("div", { class: "dialog-message", text: message }),
          input,
          h("div", { class: "dialog-buttons" }, ...buttons),
        ),
      );
      const remove = show(title, content, () => finish(labels.length - 1));
      if (input) {
        input.value = value ?? "";
        input.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" || e.isComposing) return;
          e.preventDefault();
          finish(0);
        });
        input.focus();
        input.select();
      } else buttons[0].focus();
    });
  }
  return {
    async alert(message, title) {
      await ask(message, ["OK"], title);
    },
    async confirm(message, title) {
      return (await ask(message, ["OK", "Cancel"], title)).index === 0;
    },
    async choose(message, buttons, title) {
      return (await ask(message, buttons.length ? buttons : ["OK"], title))
        .index;
    },
    async prompt(message, value = "", title) {
      const { index, text } = await ask(
        message,
        ["OK", "Cancel"],
        title,
        value,
      );
      return index === 0 ? (text ?? "") : null;
    },
  };
}
