import type { Demo } from "./index.ts";
import { REDUCE, reduced } from "./motion.ts";

const STEP = 550; // ms between lines, as in the mock
const FONT = "bold 38px 'Instrument Sans', sans-serif";
const PROMPT = "agent> pull the text in this image onto its own layer";
const LINES = [
  "$ pentimento detect-text in.png  → 1 region (22,36 248×48)",
  '$ pentimento layer extract --region 0 --name "SUMMER SALE"',
  "$ pentimento inpaint --layer 0 --region 0",
  "done: 2 layers",
];

let sketch: Pick<Demo, "show" | "unmount"> | undefined;

const layer = (name: string, fresh = false) => {
  const d = document.createElement("div");
  if (fresh) d.className = "new";
  d.innerHTML = `<span class="eye" aria-hidden="true">◉</span> `;
  d.append(name);
  return d;
};

/** The sample image in mock coordinates (400 × 200); `split` marks the text. */
function draw(c: HTMLCanvasElement, split: boolean) {
  const w = c.width;
  const x = c.getContext("2d")!;
  x.setTransform(w / 400, 0, 0, w / 400, 0, 0);
  const g = x.createLinearGradient(0, 0, 400, 200);
  g.addColorStop(0, "#29adff");
  g.addColorStop(1, "#ff77a8");
  x.fillStyle = g;
  x.fillRect(0, 0, 400, 200);
  x.fillStyle = "#ffec27";
  x.beginPath();
  x.arc(320, 60, 34, 0, 7);
  x.fill();
  x.fillStyle = "#1d2b53";
  x.beginPath();
  x.moveTo(0, 200);
  x.lineTo(120, 110);
  x.lineTo(210, 170);
  x.lineTo(290, 120);
  x.lineTo(400, 200);
  x.fill();
  x.font = FONT;
  x.fillStyle = "#fff1e8";
  x.fillText("SUMMER SALE", 28, 72);
  if (split) {
    x.setLineDash([6, 4]);
    x.strokeStyle = "#ffec27";
    x.lineWidth = 2;
    x.strokeRect(22, 36, 248, 48);
    x.setLineDash([]);
  }
}

export const mount: Demo["mount"] = async (el) => {
  if (sketch) return;
  const off = new AbortController();
  const { signal } = off;
  const c = el.querySelector("canvas")!;
  const list = el.querySelector<HTMLElement>(".layers")!;
  const cmd = el.querySelector<HTMLElement>(".cmd")!;
  const status = el.querySelector<HTMLElement>("[role=status]")!;
  let seen = false;
  let next = LINES.length;
  let timer = 0;
  let due = 0;
  let left = STEP;

  function reset() {
    clearTimeout(timer);
    timer = 0;
    left = STEP;
    list.replaceChildren(layer("Background"));
    cmd.textContent = PROMPT;
    status.textContent = "";
  }

  function line() {
    cmd.textContent += `\n${LINES[next]}`;
    // 018 R4: the browser clamps the offset if the commands wrap.
    cmd.scrollTop = Number.MAX_SAFE_INTEGER;
    if (next === 1) {
      draw(c, true);
      list.prepend(layer("Text: SUMMER SALE", true));
    }
    if (++next === LINES.length) status.textContent = "Sketch done: 2 layers";
  }

  function sync() {
    if (next === LINES.length) return;
    if (reduced()) {
      clearTimeout(timer);
      timer = 0;
      while (next < LINES.length) line();
    } else if (seen && !timer) {
      due = performance.now() + left;
      timer = window.setTimeout(() => {
        timer = 0;
        left = STEP;
        line();
        sync();
      }, left);
    } else if (!seen && timer) {
      clearTimeout(timer);
      timer = 0;
      left = Math.max(0, due - performance.now());
    }
  }

  reset();
  // 018 R4: the observer supplies the size even if mount occurs during a pan.
  const sized = new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width * devicePixelRatio);
    if (!w || c.width === w) return;
    c.width = w;
    c.height = Math.round(w / 2);
    draw(c, !!list.querySelector(".new"));
  });
  sized.observe(c);
  el.querySelector("button")!.addEventListener(
    "click",
    () => {
      reset();
      draw(c, false);
      next = 0;
      sync();
    },
    { signal },
  );
  matchMedia(REDUCE).addEventListener("change", sync, { signal });
  sketch = {
    show(visible) {
      seen = visible;
      el.classList.toggle("unseen", !seen);
      sync();
    },
    unmount() {
      off.abort();
      sized.disconnect();
      clearTimeout(timer);
    },
  };
  await document.fonts?.load(FONT);
  if (!signal.aborted) draw(c, false);
};

export function show(seen: boolean): void {
  sketch?.show(seen);
}

export function unmount(): void {
  sketch?.unmount();
  sketch = undefined;
}
