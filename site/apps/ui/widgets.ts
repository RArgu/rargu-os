// Buttons for app controls and dialogs.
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
