import type { AppMessage } from "../../app-entries";

export function input(
  post: (message: AppMessage) => void,
  signal: AbortSignal,
) {
  const capture = { capture: true, signal };
  const pointers = new Set<number>();
  let armed = false;
  let scale = 0;

  window.addEventListener(
    "pointerdown",
    (e) => {
      armed = false;
      if (!pointers.size) post({ type: "press" });
      pointers.add(e.pointerId);
    },
    capture,
  );
  const up = (e: PointerEvent) => {
    if (pointers.delete(e.pointerId) && !pointers.size)
      post({ type: "release" });
  };
  window.addEventListener("pointerup", up, capture);
  window.addEventListener("pointercancel", up, capture);
  function clear() {
    armed = false;
    scale = 0;
    if (pointers.size) post({ type: "release" });
    pointers.clear();
  }
  window.addEventListener("blur", clear, { signal });
  window.addEventListener("pagehide", clear, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) clear();
    },
    { signal },
  );
  signal.addEventListener("abort", clear);

  // The app gets Escape first. A native dialog still needs its default cancel.
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      armed = true;
      post({ type: "leave" });
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!armed || ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      armed = false;
      if (
        e.key !== "Tab" ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      post({ type: "leave", tab: true });
    },
    capture,
  );

  // Cancel here. The parent gets the message too late to stop browser zoom.
  const zoom = (e: MouseEvent, factor: number) =>
    post({ type: "zoom", factor, x: e.clientX, y: e.clientY });
  window.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (scale) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      zoom(e, Math.exp(-e.deltaY * unit * 0.01));
    },
    { ...capture, passive: false },
  );
  for (const type of ["gesturestart", "gesturechange", "gestureend"])
    window.addEventListener(
      type,
      (e) => {
        e.preventDefault();
        const g = e as MouseEvent & { scale: number };
        if (type === "gesturestart") scale = 1;
        else if (type === "gestureend") scale = 0;
        else if (scale && g.scale > 0) {
          zoom(g, g.scale / scale);
          scale = g.scale;
        }
      },
      { ...capture, passive: false },
    );
}
