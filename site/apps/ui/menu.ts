import type { MenuItem } from "../host/os";
import { h } from "./dom";

interface Open {
  el: HTMLElement;
  close(): void;
}

const stack: Open[] = [];
let nextId = 1;
let outsideBound = false;

function bindOutside(): void {
  if (outsideBound) return;
  outsideBound = true;
  document.addEventListener(
    "pointerdown",
    (ev) => {
      if (stack.length === 0) return;
      const t = ev.target as Node;
      if (stack.some((m) => m.el.contains(t))) return;
      if ((t as Element).closest?.("[data-menu-owner]")) return;
      closeMenus();
    },
    true,
  );
}

/** Closes every open menu. Returns true if anything was open. */
export function closeMenus(): boolean {
  if (stack.length === 0) return false;
  for (const m of [...stack].reverse()) m.close();
  return true;
}

export function contextMenu(at: MouseEvent, items: MenuItem[]): void {
  closeMenus();
  popupMenu(items, { x: at.clientX, y: at.clientY });
}

export interface PopupOptions {
  onClose?: () => void;
  /** Left/Right pressed at the top level (the menu bar moves to a sibling). */
  onNavigate?: (dir: -1 | 1) => void;
  parent?: Open;
  /** open beside the anchor element (a submenu), not under it */
  beside?: boolean;
}

export function popupMenu(
  items: MenuItem[],
  at: { x: number; y: number } | HTMLElement,
  opts: PopupOptions = {},
): { close(): void } {
  bindOutside();
  const root =
    [...document.querySelectorAll("dialog[open]")].at(-1) ??
    document.querySelector("main")!;
  const prevFocus = document.activeElement as HTMLElement | null;
  const el = h("div", { class: "menu", attrs: { tabindex: -1, role: "menu" } });
  const rows: { item: MenuItem; row: HTMLElement }[] = [];
  let active = -1;
  let child: { close(): void } | null = null;
  let closed = false;

  const self: Open = {
    el,
    close() {
      if (closed) return;
      closed = true;
      child?.close();
      el.remove();
      const i = stack.indexOf(self);
      if (i >= 0) stack.splice(i, 1);
      opts.onClose?.();
      if (!opts.parent && prevFocus?.isConnected)
        prevFocus.focus({ preventScroll: true });
    },
  };

  const setActive = (i: number): void => {
    if (active === i) return;
    rows[active]?.row.classList.remove("active");
    active = i;
    const row = rows[i]?.row;
    row?.classList.add("active");
    if (row) el.setAttribute("aria-activedescendant", row.id);
    else el.removeAttribute("aria-activedescendant");
    // a menu taller than its room scrolls: keep the choice in view (only the
    // menu's own scroll, no ancestor's)
    if (row) {
      if (row.offsetTop < el.scrollTop) el.scrollTop = row.offsetTop;
      else if (
        row.offsetTop + row.offsetHeight >
        el.scrollTop + el.clientHeight
      )
        el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight;
    }
    child?.close();
    child = null;
  };

  const openChild = (i: number): void => {
    const { item, row } = rows[i];
    if (!item.children || item.disabled) return;
    child?.close();
    child = popupMenu(item.children, row, {
      beside: true,
      parent: self,
      onClose: () => {
        child = null;
        if (!closed) el.focus({ preventScroll: true });
      },
    });
  };

  const activate = (i: number): void => {
    const { item } = rows[i];
    if (item.disabled) return;
    if (item.children) return openChild(i);
    closeMenus();
    item.action?.();
  };

  const move = (dir: 1 | -1): void => {
    if (rows.length === 0) return;
    let i = active;
    for (let n = 0; n < rows.length; n++) {
      i = (i + dir + rows.length) % rows.length;
      if (!rows[i].item.disabled) break;
    }
    setActive(i);
  };

  for (const item of items) {
    if (item.separator) {
      el.append(h("div", { class: "menu-sep" }));
      continue;
    }
    const idx = rows.length;
    const row = h(
      "div",
      {
        class: "menu-item" + (item.disabled ? " disabled" : ""),
        attrs: {
          id: `menu-item-${nextId++}`,
          role: "menuitem",
          "aria-disabled": item.disabled ? "true" : undefined,
          "aria-haspopup": item.children ? "menu" : undefined,
        },
        on: {
          pointerenter: () => {
            setActive(idx);
            if (item.children) openChild(idx);
          },
          click: (ev) => {
            ev.stopPropagation();
            activate(idx);
          },
        },
      },
      h(
        "span",
        { class: "menu-mark" },
        item.checked ? h("span", { class: "glyph check" }) : null,
      ),
      h("span", { class: "menu-label", text: item.label }),
      item.shortcut
        ? h("span", { class: "menu-shortcut", text: item.shortcut })
        : null,
      item.children ? h("span", { class: "glyph right" }) : null,
    );
    rows.push({ item, row });
    el.append(row);
  }

  el.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    switch (ev.key) {
      case "ArrowDown":
        move(1);
        break;
      case "ArrowUp":
        move(-1);
        break;
      case "ArrowRight":
        if (active >= 0 && rows[active].item.children) {
          openChild(active);
        } else {
          (opts.parent ? undefined : opts.onNavigate)?.(1);
        }
        break;
      case "ArrowLeft":
        if (opts.parent) self.close();
        else opts.onNavigate?.(-1);
        break;
      case "Enter":
      case " ":
        if (active >= 0) activate(active);
        break;
      case "Escape":
        self.close();
        break;
      case "Tab":
        break;
      default:
        return;
    }
    ev.preventDefault();
  });
  el.addEventListener("contextmenu", (ev) => ev.preventDefault());

  root.append(el);
  stack.push(self);

  // The page can scale down. An iframe already has its own coordinates.
  const box = root.getBoundingClientRect();
  const scale = box.width / root.clientWidth || 1;
  let x, y;
  if (at instanceof HTMLElement) {
    const r = at.getBoundingClientRect();
    x = opts.beside ? r.right - 2 * scale : r.left;
    y = opts.beside ? r.top : r.bottom;
  } else {
    ({ x, y } = at);
  }
  const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
  el.style.left = `${clamp((x - box.left) / scale, root.clientWidth - el.offsetWidth)}px`;
  el.style.top = `${clamp((y - box.top) / scale, root.clientHeight - el.offsetHeight)}px`;
  el.focus({ preventScroll: true });
  return self;
}
