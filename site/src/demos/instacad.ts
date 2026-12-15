import type { Demo } from "./index.ts";

const REDUCE = "(prefers-reduced-motion: reduce)";

type State = "idle" | "playing" | "paused" | "ended" | "error";
const LABEL: Record<State, [string, string]> = {
  idle: ["▶", "Run the agent"],
  playing: ["❚❚", "Pause"],
  paused: ["▶", "Resume"],
  ended: ["↺", "Run again"],
  error: ["↻", "Try again"],
};
const FAILED = "The recording did not load.";

let recording: Pick<Demo, "show" | "unmount"> | undefined;

export const mount: Demo["mount"] = async (el) => {
  if (recording) return;
  const v = el.querySelector("video")!;
  const button = el.querySelector<HTMLButtonElement>(".ic-run")!;
  const line = el.querySelector<HTMLElement>(".ic-state")!;
  const off = new AbortController();
  let visible = false;
  const { signal } = off;
  v.muted = true;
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
  let done = false;
  let attempt = 0;
  let previous: State | undefined;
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
    if (s === previous) return;
    previous = s;
    const [icon, text] = LABEL[s];
    button.innerHTML = `<span aria-hidden="true">${icon}</span> `;
    button.append(text);
    line.hidden = !failed;
    line.textContent = failed ? FAILED : "";
  };
  // 018 R4: a visibility pause keeps the visitor's choice.
  const sync = () => {
    if (want && visible && !failed) {
      if (v.paused) {
        const n = ++attempt;
        v.play().catch(() => {
          // 016 R6: ignore a rejection after pause, retry, media error or unmount.
          if (n !== attempt || signal.aborted || failed || !v.paused) return;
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
    v.load();
  };
  button.addEventListener(
    "click",
    () => {
      if (want) {
        want = false;
        return sync();
      }
      if (failed) {
        failed = false;
        for (const s of v.querySelectorAll("source")) s.remove();
      }
      sources();
      if (!started || done) v.currentTime = 0;
      started = want = true;
      done = false;
      sync();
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
  // 016 R6: allow the browser to try WebM if MP4 fails.
  v.addEventListener(
    "error",
    (e) => {
      if (e.target !== v && e.target !== v.querySelector("source:last-of-type"))
        return;
      failed = true;
      want = false;
      say(FAILED);
      sync();
    },
    { capture: true, signal },
  );
  // 018 R7: cancel automatic resume even while the tab is hidden.
  matchMedia(REDUCE).addEventListener(
    "change",
    (e) => {
      if (!e.matches || !want) return;
      want = false;
      sync();
    },
    { signal },
  );

  recording = {
    show(seen) {
      visible = seen;
      sync();
    },
    unmount() {
      off.abort();
      v.pause();
      v.replaceChildren();
      v.removeAttribute("src");
      v.removeAttribute("poster");
      v.load();
      sr.remove();
      button.hidden = true;
    },
  };

  // 018 R3, R8: decode the poster under the still. Run alone attaches sources.
  const poster = new Image();
  poster.src = v.dataset.poster!;
  await poster.decode();
  if (!signal.aborted) v.poster = v.dataset.poster!;
};

export function show(seen: boolean): void {
  recording?.show(seen);
}

export function unmount(): void {
  recording?.unmount();
  recording = undefined;
}
