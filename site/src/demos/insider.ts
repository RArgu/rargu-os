import type { Demo } from "./index.ts";
import {
  flagged,
  HOURS,
  insiderMarket,
  SEED,
  SPIKE,
  SPIKE_LEN,
} from "./insider-data.ts";

const REDUCE = "(prefers-reduced-motion: reduce)";
const HOUR = 20; // ms of play per market hour (mock: 0.9 h a frame at 60 fps)
const TICK = 40; // ms between draws
const GAP = 250; // ms between flagged entries, as in the mock
const UNITS = 900; // the mock canvas's width
const PAD = 40;
const FONT = "20px 'Pixel Operator', monospace";

const market = insiderMarket(SEED);
const flags = new Set(flagged(market).map((f) => f.wallet));
const SPIKE_AT = SPIKE * HOUR;
const END = Math.max(
  (HOURS - 1) * HOUR,
  flags.size ? SPIKE_AT + (flags.size - 1) * GAP : 0,
);

let chart: Pick<Demo, "show" | "unmount"> | undefined;

const hourAt = (t: number) => Math.min(HOURS - 1, Math.floor(t / HOUR));
const shownAt = (t: number) =>
  t < SPIKE_AT ? 0 : Math.min(flags.size, 1 + Math.floor((t - SPIKE_AT) / GAP));

function colors(c: HTMLCanvasElement) {
  const css = getComputedStyle(c);
  const read = (name: string) => css.getPropertyValue(`--chart-${name}`).trim();
  return {
    bg: read("bg"),
    grid: read("grid"),
    axis: read("axis"),
    band: read("band"),
    spike: read("spike"),
    dot: read("dot"),
    flag: read("flag"),
    line: read("line"),
  };
}

function draw(
  x: CanvasRenderingContext2D,
  H: number,
  color: ReturnType<typeof colors>,
  at: number,
) {
  const W = UNITS;
  const X = (i: number) => PAD + (i / (HOURS - 1)) * (W - PAD * 2);
  const Y = (p: number) => H - PAD - p * (H - PAD * 2);
  x.fillStyle = color.bg;
  x.fillRect(0, 0, W, H);
  x.strokeStyle = color.grid;
  x.lineWidth = 1;
  x.fillStyle = color.axis;
  x.font = FONT;
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    x.beginPath();
    x.moveTo(PAD, Y(p));
    x.lineTo(W - PAD, Y(p));
    x.stroke();
    x.fillText(`${Math.round(p * 100)}¢`, 4, Y(p) + 6);
  }
  const upto = hourAt(at);
  if (upto >= SPIKE) {
    x.fillStyle = color.band;
    x.fillRect(X(SPIKE), PAD, X(SPIKE + SPIKE_LEN) - X(SPIKE), H - PAD * 2);
    x.fillStyle = color.spike;
    x.fillText("spike", X(SPIKE) + 4, PAD + 16);
  }
  for (const t of market.trades) {
    if (t.hour > upto) continue;
    x.beginPath();
    x.arc(X(t.hour), Y(market.price[t.hour]), Math.sqrt(t.size) * 2, 0, 7);
    x.fillStyle = flags.has(t.wallet) && upto >= SPIKE ? color.flag : color.dot;
    x.fill();
  }
  x.strokeStyle = color.line;
  x.lineWidth = 3;
  x.beginPath();
  for (let i = 0; i <= upto; i++) {
    const [px, py] = [X(i), Y(market.price[i])];
    if (i) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.stroke();
}

export const mount: Demo["mount"] = async (el) => {
  if (chart) return;
  const c = el.querySelector("canvas")!;
  const x = c.getContext("2d");
  if (!x) throw new Error("Insider needs a 2D canvas");
  const off = new AbortController();
  const { signal } = off;
  const motion = matchMedia(REDUCE);
  const replay = el.querySelector<HTMLButtonElement>(".ins-replay")!;
  const footer = el.closest(".sheet-win")!.querySelector(".ins-t")!;
  const entries = el.querySelectorAll<HTMLElement>(".flags > div");
  const note = el.querySelector<HTMLElement>(".flags > .note")!;
  let seen = false;
  let played = false;
  let timer = 0;
  let at = END;
  let width = 0;
  let height = 0;
  let color = colors(c);

  // 018 R4: only resize and resolution changes update the bitmap and transform.
  const paint = () => {
    if (width && height) draw(x, (height * UNITS) / width, color, at);
  };
  const resize = () => {
    if (!width || !height) return;
    c.width = Math.round(width * devicePixelRatio);
    c.height = Math.round(height * devicePixelRatio);
    x.setTransform(
      c.width / UNITS,
      0,
      0,
      (c.height / height) * (width / UNITS),
      0,
      0,
    );
    paint();
  };
  function ratio() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      "change",
      () => {
        resize();
        ratio();
      },
      { once: true, signal },
    );
  }

  function render() {
    footer.textContent = `t = ${hourAt(at)}h of ${HOURS}h`;
    const n = shownAt(at);
    entries.forEach((d, i) => (d.hidden = i >= n));
    note.hidden = n > 0;
    paint();
  }

  function sync() {
    clearTimeout(timer);
    if (motion.matches && at < END) {
      at = END;
      render();
    }
    if (seen && at < END)
      timer = window.setTimeout(() => {
        at = Math.min(END, at + TICK);
        render();
        sync();
      }, TICK);
  }

  function play() {
    played = true;
    at = motion.matches ? END : 0;
    render();
    sync();
  }

  chart = {
    show(visible) {
      seen = visible;
      if (seen && !played) play();
      else sync();
    },
    unmount() {
      off.abort();
      clearTimeout(timer);
      replay.hidden = true;
    },
  };
  ratio();
  matchMedia("(prefers-color-scheme: dark)").addEventListener(
    "change",
    () => {
      color = colors(c);
      paint();
    },
    { signal },
  );
  motion.addEventListener("change", sync, { signal });
  replay.hidden = false;
  replay.addEventListener("click", play, { signal });
  await document.fonts?.load(FONT);
  if (signal.aborted) return;
  // 018 R3: keep the still until the first sized draw.
  await new Promise<void>((resolve) => {
    const sized = new ResizeObserver(([{ contentRect }]) => {
      if (!contentRect.width || !contentRect.height) return;
      width = Math.round(contentRect.width);
      height = Math.round(contentRect.height);
      resize();
      resolve();
    });
    signal.addEventListener("abort", () => {
      sized.disconnect();
      resolve();
    });
    sized.observe(c);
  });
};

export function show(seen: boolean): void {
  chart?.show(seen);
}

export function unmount(): void {
  chart?.unmount();
  chart = undefined;
}
