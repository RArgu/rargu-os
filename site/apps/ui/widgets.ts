// Widgets for app controls and dialogs.
import { h } from "./dom";
import { icon } from "./icons";

export interface ButtonOptions {
  icon?: string;
  tip?: string;
  class?: string;
  primary?: boolean;
  disabled?: boolean;
}

export function button(
  label: string,
  onClick: (ev: MouseEvent) => void,
  opts: ButtonOptions = {},
): HTMLButtonElement {
  const el = h(
    "button",
    {
      class: "btn" + (opts.class ? " " + opts.class : ""),
      tip: opts.tip,
      attrs: {
        type: "button",
        disabled: opts.disabled,
        "data-primary": opts.primary,
      },
      on: { click: onClick },
    },
    opts.icon ? icon(opts.icon) : null,
    label ? h("span", { text: label }) : null,
  );
  return el;
}

export function radioGroup<T extends string>(
  name: string,
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): HTMLElement {
  const el = h("div", { class: "col gap" });
  for (const o of options) {
    const input = h("input", { attrs: { type: "radio", name } });
    input.checked = o.value === value;
    input.addEventListener("change", () => input.checked && onChange(o.value));
    el.append(
      h("label", { class: "check" }, input, h("span", { text: o.label })),
    );
  }
  return el;
}

export function segmented<T extends string | number>(
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): { el: HTMLElement; set(v: T): void } {
  const el = h("div", { class: "segmented" });
  const buttons = new Map<T, HTMLElement>();
  const set = (v: T): void => {
    for (const [k, b] of buttons) b.classList.toggle("on", k === v);
  };
  for (const o of options) {
    const b = h("button", {
      text: o.label,
      attrs: { type: "button" },
      on: {
        click: () => {
          set(o.value);
          onChange(o.value);
        },
      },
    });
    buttons.set(o.value, b);
    el.append(b);
  }
  set(value);
  return { el, set };
}

export interface StepperOptions {
  min: number;
  max: number;
  format?: (v: number) => string;
  /** called when the value itself is tapped */
  onTapValue?: () => void;
}

export function stepper(
  value: number,
  onChange: (v: number) => void,
  opts: StepperOptions,
): { el: HTMLElement; set(v: number): void } {
  let v = value;
  const fmt = opts.format ?? String;
  const out = h("button", {
    class: "stepper-value",
    text: fmt(v),
    attrs: { type: "button" },
    on: { click: () => opts.onTapValue?.() },
  });
  const bump = (d: number): void => {
    const next = Math.min(opts.max, Math.max(opts.min, v + d));
    if (next === v) return;
    v = next;
    out.textContent = fmt(v);
    onChange(v);
  };
  const arrow = (dir: 1 | -1): HTMLElement =>
    h(
      "button",
      {
        attrs: { type: "button", "aria-label": dir > 0 ? "up" : "down" },
        on: { click: () => bump(dir) },
      },
      h("span", { class: `glyph ${dir > 0 ? "up" : "down"}` }),
    );
  const el = h(
    "div",
    { class: "stepper" },
    out,
    h("div", { class: "stepper-arrows" }, arrow(1), arrow(-1)),
  );
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowUp") bump(1);
    else if (ev.key === "ArrowDown") bump(-1);
  });
  return {
    el,
    set(n) {
      v = n;
      out.textContent = fmt(v);
    },
  };
}

export function slider(
  value: number,
  min: number,
  max: number,
  onInput: (v: number) => void,
): HTMLInputElement {
  const el = h("input", { attrs: { type: "range", min, max, step: 1 } });
  const paint = (): void => {
    const pct =
      max === min ? 0 : ((Number(el.value) - min) / (max - min)) * 100;
    el.style.setProperty("--fill", pct + "%");
  };
  el.value = String(value);
  paint();
  el.addEventListener("input", () => {
    paint();
    onInput(Number(el.value));
  });
  // lets callers update the value programmatically and keep the fill in sync
  (el as HTMLInputElement & { sync?: () => void }).sync = paint;
  return el;
}

export function syncSlider(el: HTMLInputElement, value: number): void {
  el.value = String(value);
  (el as HTMLInputElement & { sync?: () => void }).sync?.();
}
