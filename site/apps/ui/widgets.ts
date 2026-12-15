// Buttons and radio groups for app controls and dialogs.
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
