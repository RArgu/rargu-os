import FRAMES from "./castlewars-frames.ts";
import type { Demo } from "./index.ts";
import { REDUCE, reduced } from "./motion.ts";

const SCALE = 2;
type Animation = keyof Sprite["frames"]["tags"];

interface Sprite {
  frames: (typeof FRAMES)[keyof typeof FRAMES];
  img: HTMLImageElement | null;
  /** the frame shown, by index in the sheet */
  f: number;
  /** ms left on it while stopped; `due` is its end while running */
  left: number;
  due: number;
}
const units: Sprite[] = Object.values(FRAMES).map((frames) => ({
  frames,
  img: null,
  f: 0,
  left: 0,
  due: 0,
}));

let root: HTMLElement | null = null;
let off: AbortController | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let anim: Animation = "idle";
let paused = false;
let shown = false;
let ready = false;
let timer = 0;

const running = () => ready && shown && !paused && !reduced();

function rewind(): void {
  for (const u of units) {
    u.f = u.frames.tags[anim][0];
    u.left = u.frames.durations[u.f];
  }
}

function draw(): void {
  if (!ready || !ctx) return;
  const c = ctx.canvas;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.width, c.height);
  // the mock's 3 × 2 grid: columns 186 px, each row's feet on its baseline
  units.forEach(({ frames: { w, h }, img, f }, i) => {
    const cx = (i % 3) * 186 + 93;
    const base = Math.floor(i / 3) * 125 + 118;
    ctx!.drawImage(
      img!,
      f * w,
      0,
      w,
      h,
      Math.round(cx - (w * SCALE) / 2),
      base - h * SCALE,
      w * SCALE,
      h * SCALE,
    );
  });
}

function schedule(): void {
  const next = Math.min(...units.map((u) => u.due));
  timer = window.setTimeout(step, Math.max(0, next - performance.now()));
}

function step(): void {
  timer = 0;
  const now = performance.now();
  let moved = false;
  for (const u of units) {
    const [a, b] = u.frames.tags[anim];
    while (u.due <= now) {
      u.f = u.f >= b ? a : u.f + 1;
      u.due += u.frames.durations[u.f];
      moved = true;
    }
  }
  if (moved) draw();
  schedule();
}

// 018 R4: one timeout for all units. Each keeps its remaining time while unseen.
function sync(): void {
  const now = performance.now();
  if (running() && !timer) {
    for (const u of units) u.due = now + u.left;
    schedule();
  } else if (!running() && timer) {
    clearTimeout(timer);
    timer = 0;
    for (const u of units) u.left = Math.max(0, u.due - now);
  }
}

function choose(a: Animation): void {
  anim = a;
  for (const b of root!.querySelectorAll<HTMLElement>("[data-anim]"))
    b.setAttribute("aria-pressed", `${b.dataset.anim === a}`);
  root!.closest(".sheet-win")!.querySelector(".cw-info")!.textContent = a;
  clearTimeout(timer);
  timer = 0;
  rewind();
  draw();
  sync();
}

// 005 R5: settle all six so Retry can keep each successful decode.
async function load(signal: AbortSignal) {
  const state = root!.querySelector<HTMLElement>(".cw-state")!;
  const retry = state.querySelector<HTMLButtonElement>(".cw-retry")!;
  state.hidden = false;
  state.querySelector("[role=status]")!.textContent = "Loading units…";
  retry.hidden = true;
  await Promise.allSettled(
    units
      .filter((u) => !u.img)
      .map(async (u) => {
        const img = new Image();
        img.src = u.frames.src;
        await img.decode();
        if (!signal.aborted) u.img = img;
      }),
  );
  if (signal.aborted) return;
  if (units.some((u) => !u.img)) {
    state.querySelector("[role=status]")!.textContent =
      "Couldn't load the units.";
    retry.hidden = false;
    return;
  }
  state.hidden = true;
  ready = true;
  draw();
  sync();
}

export const mount: Demo["mount"] = async (el) => {
  if (root) return;
  root = el;
  off = new AbortController();
  const signal = off.signal;
  ctx = el.querySelector("canvas")!.getContext("2d");
  if (!ctx) throw new Error("Castle Wars needs a 2D canvas");
  for (const b of el.querySelectorAll<HTMLElement>("[data-anim]"))
    b.addEventListener("click", () => choose(b.dataset.anim as Animation), {
      signal,
    });
  const pause = el.querySelector<HTMLElement>(".cw-pause")!;
  pause.textContent = "pause";
  pause.addEventListener(
    "click",
    () => {
      paused = !paused;
      pause.textContent = paused ? "resume" : "pause";
      sync();
    },
    { signal },
  );
  const retry = el.querySelector<HTMLElement>(".cw-retry")!;
  retry.addEventListener(
    "click",
    () => {
      // the button hides while loading: the focus goes to the animation
      if (document.activeElement === retry)
        el.querySelector<HTMLElement>('[aria-pressed="true"]')!.focus();
      void load(signal);
    },
    { signal },
  );
  // 018 R7: rewind even when paused or off screen.
  matchMedia(REDUCE).addEventListener(
    "change",
    (e) => {
      sync();
      if (e.matches) {
        rewind();
        draw();
      }
    },
    { signal },
  );
  choose("idle");
  await load(signal);
};

export function show(visible: boolean): void {
  shown = visible;
  if (root) sync();
}

export function unmount(): void {
  if (!root) return;
  off!.abort();
  clearTimeout(timer);
  timer = 0;
  paused = shown = ready = false;
  for (const u of units) u.img = null;
  root = ctx = off = null;
}
