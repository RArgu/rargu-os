// Spec 016 R4 to R10: the InstaCAD recording. Nothing plays while idle: the
// poster loads when the window comes near the view (`load`), the video only
// on the first Run. It plays only while the window is in the view and the
// tab is visible (`show`). No timers: the state follows the media events.
import "./instacad.css";
import { REDUCE } from "../view";
import { ownPresses } from "./press";

type State = "idle" | "playing" | "paused" | "ended" | "error";
const LABEL: Record<State, [string, string]> = {
  idle: ["▶", "Run the agent"],
  playing: ["❚❚", "Pause"],
  paused: ["▶", "Resume"],
  ended: ["↺", "Run again"],
  error: ["↻", "Try again"],
};
const SAY: Partial<Record<State, string>> = {
  playing: "Playing",
  paused: "Paused",
  ended: "Recording ended",
};

let root: HTMLElement | null = null;
let video: HTMLVideoElement | null = null;
let off: AbortController | null = null;
/** the window is in the view and the tab is visible */
let visible = false;
/** paused by the rules (out of view, hidden tab), to go on when they allow */
let held = false;

/** `stop` ends the view's motion when the button is pressed (001 R21). */
export function mount(el: HTMLElement, stop?: () => void): void {
  if (root) return;
  const v = el.querySelector("video");
  const button = el.querySelector<HTMLButtonElement>(".ic-run");
  const line = el.querySelector<HTMLElement>(".ic-state");
  if (!v || !button || !line) return;
  root = el;
  video = v;
  off = new AbortController();
  const { signal } = off;
  const sr = document.createElement("p");
  sr.className = "sr ic-say";
  sr.setAttribute("role", "status");
  el.append(sr);
  line.removeAttribute("role");
  line.textContent = "";
  line.hidden = true;
  button.hidden = false;
  let state: State = "idle";
  // `say`: announce the state (Playing only once the media plays)
  const set = (s: State, say = true) => {
    state = s;
    const [icon, text] = LABEL[s];
    button.innerHTML = `<span aria-hidden="true">${icon}</span> `;
    button.append(text);
    if (say) sr.textContent = SAY[s] ?? "";
    line.hidden = s !== "error";
    line.textContent = s === "error" ? "The recording did not load." : "";
  };
  set("idle");
  // a play() refused by the browser (autoplay rules, a load error) leaves
  // the paused state; the error event says the rest
  const play = () => {
    held = false;
    v.play().catch(() => {
      // unmounted meanwhile: nothing to update
      if (!signal.aborted && state === "playing") set("paused");
    });
  };
  const sources = () => {
    if (v.querySelector("source")) return;
    for (const [type, key] of [
      // the original first; the VP9 copy for browsers without H.264
      ["video/mp4", "mp4"],
      ["video/webm", "webm"],
    ]) {
      const s = document.createElement("source");
      s.type = type;
      s.src = v.dataset[key]!;
      v.append(s);
    }
    load();
    v.load();
  };
  ownPresses(el, signal, stop);
  button.addEventListener(
    "click",
    () => {
      if (state === "playing") {
        // still waiting for the view: a pause has no media event
        if (held && v.paused) {
          held = false;
          return set("paused");
        }
        return v.pause();
      }
      if (state === "error") {
        for (const s of v.querySelectorAll("source")) s.remove();
        set("idle");
      }
      sources();
      if (state === "ended" || state === "idle") v.currentTime = 0;
      // asked for while out of view: it starts when the window is seen
      if (!visible) {
        held = true;
        return set("playing", false);
      }
      set("playing", false);
      play();
    },
    { signal },
  );
  v.addEventListener("playing", () => set("playing"), { signal });
  v.addEventListener(
    "pause",
    () => {
      if (!held && !v.ended && state !== "error") set("paused");
    },
    { signal },
  );
  v.addEventListener("ended", () => set("ended"), { signal });
  // the last source failing means no source could play; an error on the
  // video itself is a fatal media error
  v.addEventListener(
    "error",
    (e) => {
      if (e.target === v || e.target === v.querySelector("source:last-of-type"))
        set("error");
    },
    { capture: true, signal },
  );
  // R8: reduced motion turned on while it plays pauses it
  matchMedia(REDUCE).addEventListener(
    "change",
    (e) => {
      if (e.matches && !v.paused) {
        held = false;
        v.pause();
      }
    },
    { signal },
  );
  shown = (on) => {
    visible = on;
    if (!on && !v.paused) {
      held = true;
      v.pause();
    } else if (on && held && state === "playing") play();
  };
}

let shown: ((on: boolean) => void) | null = null;

/** R5: the poster, when the window first comes near the view or is used. */
export function load(): void {
  if (video && !video.poster) video.poster = video.dataset.poster!;
}

/** R7: in the view with the tab visible, or not. */
export function show(on: boolean): void {
  visible = on;
  shown?.(on);
}

export function unmount(): void {
  if (video) {
    held = false;
    video.pause();
    for (const s of video.querySelectorAll("source")) s.remove();
    video.removeAttribute("src");
    video.load();
  }
  off?.abort();
  root?.querySelector(".ic-say")?.remove();
  root?.querySelector<HTMLElement>(".ic-run")?.setAttribute("hidden", "");
  off = null;
  shown = null;
  video = null;
  root = null;
}
