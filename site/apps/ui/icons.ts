import { h } from "./dom";

// Only buttons that use an icon request its PNG.
const icons = import.meta.glob<string>("./icons/*.png", {
  eager: true,
  query: "?no-inline",
  import: "default",
});

export function icon(name: string): HTMLElement {
  const path = icons[`./icons/${name}.png`];
  if (!path) return h("span", { class: "icon" });
  const url = `url("${path}")`;
  // The black glyphs take the theme text color. Keep multicolor art intact.
  const glyph = [
    "undo-16",
    "tool-line",
    "tool-rect",
    "tool-ellipse",
    "tool-select",
  ].includes(name);
  return h("span", {
    class: "icon",
    data: { icon: name },
    style: glyph
      ? { maskImage: url, backgroundColor: "var(--text)" }
      : { backgroundImage: url },
  });
}
