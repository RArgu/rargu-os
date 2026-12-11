// Spec 016 R4 to R10: the InstaCAD recording. Nothing plays while idle: the
// poster loads when the window comes near the view (`load`), the video only
// on the first Run. No timers. Two facts decide playback: the visitor wants
// it (`want`: Run or Resume sets it; Pause, the end, an error and reduced
// motion clear it) and the window is shown (`show`: in the view, tab
// visible). It plays only while both hold (Codex 016 impl #1).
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
const FAILED = "The recording did not load.";

let root: HTMLElement | null = null;
let video: HTMLVideoElement | null = null;
let off: AbortController | null = null;
/** the window is in the view and the tab is visible */
let visible = false;
/** the mounted demo's rule: play or pause after a change */
let sync: (() => void) | null = null;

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
  // one status region for playing, paused, ended and errors
  const sr = document.createElement("p");
  sr.className = "sr ic-say";
  sr.setAttribute("role", "status");
  el.append(sr);
  line.removeAttribute("role");
  line.textContent = "";
  line.hidden = true;
  button.hidden = false;
  let want = false;
  let started = false;
  let failed = false;
  /** the clip played to its end */
  let done = false;
  /** the current play() call; an older one's result is ignored */
  let attempt = 0;
  const say = (text: string) => (sr.textContent = text);
  const label = () => {
    const s: State = failed
      ? "error"
      : want
        ? "playing"
        : done
          ? "ended"
          : started
            ? "paused"
            : "idle";
    const [icon, text] = LABEL[s];
    button.innerHTML = `<span aria-hidden="true">${icon}</span> `;
    button.append(text);
    line.hidden = !failed;
    line.textContent = failed ? FAILED : "";
  };
  sync = () => {
    if (want && visible && !failed) {
      if (v.paused) {
        const n = ++attempt;
        v.play().catch(() => {
          // a later call, a pause by the rules, or unmount: not a refusal
          if (n !== attempt || signal.aborted || !v.paused) return;
          // the browser refused to play: the visitor presses again
          want = false;
          say("Paused");
          label();
        });
      }
    } else if (!v.paused) {
      attempt++;
      v.pause();
    }
    label();
  };
  label();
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
      if (want) {
        want = false;
        return sync!();
      }
      if (failed) {
        failed = false;
        for (const s of v.querySelectorAll("source")) s.remove();
      }
      sources();
      if (!started || done) v.currentTime = 0;
      started = want = true;
      done = false;
      // play() runs in the press when the window is shown
      sync!();
    },
    { signal },
  );
  v.addEventListener("playing", () => say("Playing"), { signal });
  v.addEventListener("pause", () => !v.ended && !failed && say("Paused"), {
    signal,
  });
  v.addEventListener(
    "ended",
    () => {
      want = false;
      done = true;
      say("Recording ended");
      label();
    },
    { signal },
  );
  // the last source failing means no source could play; an error on the
  // video itself is a fatal media error
  v.addEventListener(
    "error",
    (e) => {
      if (e.target !== v && e.target !== v.querySelector("source:last-of-type"))
        return;
      failed = true;
      want = false;
      say(FAILED);
      sync!();
    },
    { capture: true, signal },
  );
  // R8: reduced motion turned on stops it, also while the rules hold it, so
  // it does not go on by itself (Codex 016 impl #2)
  matchMedia(REDUCE).addEventListener(
    "change",
    (e) => {
      if (!e.matches || !want) return;
      want = false;
      sync!();
    },
    { signal },
  );
}

/** R5: the poster, when the window first comes near the view or is used. */
export function load(): void {
  if (video && !video.poster) video.poster = video.dataset.poster!;
}

/** R7: in the view with the tab visible, or not. */
export function show(on: boolean): void {
  visible = on;
  sync?.();
}

export function unmount(): void {
  off?.abort();
  sync = null;
  if (video) {
    video.pause();
    for (const s of video.querySelectorAll("source")) s.remove();
    video.removeAttribute("src");
    video.load();
  }
  root?.querySelector(".ic-say")?.remove();
  root?.querySelector<HTMLElement>(".ic-run")?.setAttribute("hidden", "");
  off = null;
  video = null;
  root = null;
}
