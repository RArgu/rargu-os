// DOM helpers for the app and its host.

export type Child = Node | string | number | null | undefined | false;

export interface Props {
  class?: string;
  text?: string;
  tip?: string;
  data?: Record<string, string | number | undefined>;
  style?: Record<string, string>;
  on?: {
    [K in keyof HTMLElementEventMap]?: (ev: HTMLElementEventMap[K]) => void;
  };
  attrs?: Record<string, string | number | boolean | undefined>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.class) el.className = props.class;
    if (props.text !== undefined) el.textContent = props.text;
    if (props.tip) el.dataset.tip = props.tip;
    for (const [k, v] of Object.entries(props.data ?? {})) {
      if (v !== undefined) el.dataset[k] = String(v);
    }
    for (const [k, v] of Object.entries(props.style ?? {})) {
      if (k.startsWith("--")) el.style.setProperty(k, v);
      else (el.style as unknown as Record<string, string>)[k] = v;
    }
    for (const [k, fn] of Object.entries(props.on ?? {})) {
      el.addEventListener(k, fn as EventListener);
    }
    for (const [k, v] of Object.entries(props.attrs ?? {})) {
      if (v === false || v === undefined) continue;
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  append(el, ...children);
  return el;
}

function append(el: Element, ...children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Logical px to a CSS length. */
export function u(n: number): string {
  return `calc(var(--u) * ${n})`;
}
