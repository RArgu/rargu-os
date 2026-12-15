import day from "./default.json";
import night from "./night.json";
import "../ui/tokens.css";
import "../ui/base.css";
import "./page.css";

export const themes = {
  "/etc/themes/default.json": JSON.stringify(day),
  "/etc/themes/night.json": JSON.stringify(night),
};

export function startStyles(signal: AbortSignal) {
  const root = document.documentElement;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new Set<(event: { name: string }) => void>();
  let name: string;

  function applyTheme() {
    const theme = dark.matches ? night : day;
    name = theme.name;
    theme.palette.forEach((color, i) =>
      root.style.setProperty("--p" + i, color),
    );
    for (const [role, i] of Object.entries(theme.roles))
      root.style.setProperty("--t-" + role, theme.palette[i]);
    for (const cb of listeners) cb({ name });
  }
  const motion = () =>
    (root.dataset.motion = reduced.matches ? "reduced" : "full");
  applyTheme();
  motion();
  dark.addEventListener("change", applyTheme, { signal });
  reduced.addEventListener("change", motion, { signal });
  return {
    get: () => name,
    subscribe(_topic: "sys:theme", cb: (event: { name: string }) => void) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}
