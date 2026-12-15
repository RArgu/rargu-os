import type { MenuSpec } from "./os";
import { h } from "../ui/dom";
import { closeMenus, popupMenu } from "../ui/menu";
import { matchShortcut } from "./shortcuts";

export function menuBar(area: HTMLElement, signal: AbortSignal) {
  const bar = h("div", { class: "host-root host-bar" });
  let menu: MenuSpec;
  // A canvas press or a WebKit button click can leave focus on the page body.
  document.addEventListener(
    "keydown",
    (ev) => {
      if (
        ev.defaultPrevented ||
        !menu ||
        document.querySelector("dialog[open]")
      )
        return;
      const item = matchShortcut(menu.items, ev);
      if (item) {
        ev.preventDefault();
        item.action?.();
      }
    },
    { signal },
  );
  // the row's open menu and its headers
  let popup: { close(): void } | null = null;
  let heads: HTMLElement[] = [];

  return (next: MenuSpec): void => {
    menu = next;
    popup?.close();
    const at = heads.indexOf(document.activeElement as HTMLElement);
    heads = [];
    const items = menu.items.filter((i) => !i.separator);
    const n = items.length;
    /** The next header from `i` in direction `d` that is not disabled. */
    const step = (i: number, d: number): number => {
      for (let k = 1; k < n; k++) {
        const j = (((i + d * k) % n) + n) % n;
        if (!items[j].disabled) return j;
      }
      return i;
    };
    let openAt = -1;
    const open = (i: number): void => {
      const item = items[i];
      if (item.disabled) return;
      closeMenus();
      if (!item.children) return item.action?.();
      openAt = i;
      heads[i].classList.add("open");
      const p = popupMenu(item.children, heads[i], {
        onClose: () => {
          heads[i].classList.remove("open");
          if (openAt === i) openAt = -1;
          if (popup === p) popup = null;
        },
        onNavigate: (dir) => open(step(i, dir)),
      });
      popup = p;
    };
    const row = h(
      "div",
      { class: "menubar", attrs: { role: "menubar" } },
      ...items.map(
        (item, i) =>
          (heads[i] = h("button", {
            class: "menubar-item",
            text: item.label,
            attrs: {
              type: "button",
              "data-menu-owner": true,
              disabled: item.disabled,
            },
            on: {
              // a press leaves the focus where it was (in every browser),
              // so a menu and its dialogs give it back there
              mousedown: (e) => e.preventDefault(),
              click: () => (openAt === i ? closeMenus() : open(i)),
              pointerenter: () => {
                if (openAt >= 0 && openAt !== i) open(i);
              },
              keydown: (e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  open(i);
                } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  heads[step(i, e.key === "ArrowRight" ? 1 : -1)].focus();
                }
              },
            },
          })),
      ),
    );
    bar.replaceChildren(row);
    if (!bar.isConnected) area.prepend(bar);
    if (at >= 0) heads[Math.min(at, n - 1)]?.focus({ preventScroll: true });
  };
}
