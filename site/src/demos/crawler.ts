import { crawl, precision, ROW_CAP, type Page } from "./crawler-data.ts";
import type { Demo } from "./index.ts";

const REDUCE = "(prefers-reduced-motion: reduce)";
const reduced = () => matchMedia(REDUCE).matches;

const STEP_MS = 700;
const PREFILL = 10;

let root: HTMLElement | null = null;
let off: AbortController | null = null;
let pause: HTMLButtonElement | null = null;
let state: ReturnType<typeof crawl> | null = null;
let ended = false;
let paused = false;
let shown = false;
let timer = 0;

const running = () => !!root && shown && !paused && !ended && !reduced();

/** Takes one step; false when the source has ended. */
function advance(): boolean {
  if (!ended && !state!.step()) ended = true;
  return !ended;
}

function row(p: Page): HTMLLIElement {
  const li = document.createElement("li");
  if (!p.ok) li.className = "no";
  const score = document.createElement("i");
  score.textContent = p.score.toFixed(2);
  li.append(`${p.ok ? "✓" : "✗"} `, score, ` ${p.host}/${p.path}`);
  return li;
}

function render(): void {
  const cols = root!.querySelectorAll(".col");
  state!.cols.forEach((c, k) => {
    const p = precision(c);
    cols[k].querySelector("h4 span:last-child")!.textContent =
      p === null ? "–" : `${Math.round(p * 100)}%`;
    cols[k].querySelector("ul")!.replaceChildren(...c.rows.map(row));
  });
  root!.closest(".sheet-win")!.querySelector(".cr-stat")!.textContent =
    `${state!.total()} pages · precision shown per strategy`;
}

/** Reduced motion: steps until every column is full, at once. */
function fill(): void {
  for (
    let i = 0;
    i < 1000 && state!.cols.some((c) => c.rows.length < ROW_CAP);
    i++
  )
    if (!advance()) break;
}

function tick(): void {
  timer = 0;
  if (!advance()) return;
  render();
  sync();
}

/** Starts or stops the timer chain to match the state. */
function sync(): void {
  if (running() && !timer) timer = window.setTimeout(tick, STEP_MS);
  else if (!running() && timer) {
    clearTimeout(timer);
    timer = 0;
  }
}

function label(): void {
  pause!.setAttribute("aria-label", paused ? "Resume" : "Pause");
  pause!.textContent = paused ? "▶" : "❚❚";
}

export const mount: Demo["mount"] = async (el) => {
  if (root) return;
  root = el;
  off = new AbortController();
  const signal = off.signal;
  state = crawl();
  ended = paused = false;
  for (let i = 0; i < PREFILL && advance(); i++);
  if (reduced()) fill();
  render();
  // 018 R1: the frame moves this button into the bar when mount resolves.
  pause = el.querySelector<HTMLButtonElement>(".cr-pause")!;
  label();
  pause.hidden = false;
  pause.addEventListener(
    "click",
    () => {
      paused = !paused;
      label();
      sync();
    },
    { signal },
  );
  matchMedia(REDUCE).addEventListener(
    "change",
    (e) => {
      if (e.matches) {
        fill();
        render();
      }
      sync();
    },
    { signal },
  );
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
  shown = false;
  root = off = pause = state = null;
}
