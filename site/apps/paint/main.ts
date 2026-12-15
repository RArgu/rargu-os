// Paint: a small pixel editor. The picture lives in one ImageData that the
// integer algorithms in raster.ts draw into; the visible canvas is always an
// exact copy of it, so saving is just encoding that canvas.
import "./styles.css";
import type { OS } from "../host/os";
import { h, u } from "../ui/dom";
import { icon } from "../ui/icons";
import { button, radioGroup } from "../ui/widgets";
import {
  appName,
  baseOf,
  errorMessage,
  helpMenu,
  loadConfig,
  saveConfig,
  askToSave,
} from "../lib/open";
import {
  blit,
  copyRegion,
  ellipse,
  fillRect,
  floodFill,
  getPixel,
  hexToRgb,
  line,
  rect,
  rgbToHex,
  type Pixels,
  type Rgb,
} from "./raster";

type Tool =
  | "pencil"
  | "eraser"
  | "fill"
  | "line"
  | "rect"
  | "ellipse"
  | "select"
  | "picker";
type Zoom = 1 | 2 | 4;
type Brush = 1 | 2 | 4;

interface Config {
  zoom: Zoom;
  grid: boolean;
  brush: Brush;
  tool: Tool;
  rectFilled: boolean;
  ellipseFilled: boolean;
  /** palette slots; -1 picks the darkest (fg) or lightest (bg) color of the theme */
  fg: number;
  bg: number;
  newSize: string;
}

interface Point {
  x: number;
  y: number;
}

interface Selection {
  x: number;
  y: number;
  w: number;
  h: number;
  /** set once the region has been cut out and floats above the picture */
  pixels: Pixels | null;
  /** the picture with the hole left by the cut */
  under: Pixels | null;
}

interface Stroke {
  id: number;
  tool: Tool;
  color: Rgb;
  start: Point;
  last: Point;
  /** the picture before this stroke, for shape previews */
  base: Pixels | null;
  /** an undo snapshot was taken for this stroke */
  pushed: boolean;
  mode: "draw" | "marquee" | "move";
  grab: Point;
}

const TOOLS: { id: Tool; label: string; icon: string }[] = [
  { id: "pencil", label: "Pencil", icon: "tool-pencil" },
  { id: "eraser", label: "Eraser", icon: "tool-eraser" },
  { id: "fill", label: "Fill", icon: "tool-fill" },
  { id: "line", label: "Line", icon: "tool-line" },
  { id: "rect", label: "Rect", icon: "tool-rect" },
  { id: "ellipse", label: "Ellipse", icon: "tool-ellipse" },
  { id: "select", label: "Select", icon: "tool-select" },
  { id: "picker", label: "Picker", icon: "tool-picker" },
];
const SIZES = [
  { id: "160x100", w: 160, h: 100 },
  { id: "320x200", w: 320, h: 200 },
  { id: "640x400", w: 640, h: 400 },
];
const ZOOMS: Zoom[] = [1, 2, 4];
const BRUSHES: Brush[] = [1, 2, 4];
const CLASSIC = [
  "#000000",
  "#1d2b53",
  "#7e2553",
  "#008751",
  "#ab5236",
  "#5f574f",
  "#c2c3c7",
  "#fff1e8",
  "#ff004d",
  "#ffa300",
  "#ffec27",
  "#00e436",
  "#29adff",
  "#83769c",
  "#ff77a8",
  "#ffccaa",
];
const UNDO_DEPTH = 32;
// keeps 32 undo snapshots within a sane amount of memory
const MAX_SIDE = 800;

const luminance = (c: Rgb): number =>
  ((c >> 16) & 255) * 299 + ((c >> 8) & 255) * 587 + (c & 255) * 114;

export default async function main(os: OS): Promise<void> {
  const config = await loadConfig<Config>(os, {
    zoom: 1,
    grid: false,
    brush: 1,
    tool: "pencil",
    rectFilled: false,
    ellipseFilled: false,
    fg: -1,
    bg: -1,
    newSize: "320x200",
  });
  if (!ZOOMS.includes(config.zoom)) config.zoom = 1;
  if (!BRUSHES.includes(config.brush)) config.brush = 1;
  if (!TOOLS.some((t) => t.id === config.tool)) config.tool = "pencil";

  let palette = await loadPalette();
  let fg = slotColor(config.fg, false);
  let bg = config.bg < 0 ? 0xffffff : slotColor(config.bg, true);

  let doc = blank(320, 200);
  let path: string | null = null;
  let dirty = false;
  /** every edit and every new picture adds one: a Save or Open that waits can see it is old */
  let version = 0;
  let opens = 0;
  let saving = Promise.resolve(true);
  let forceClose = false;
  let undoStack: ImageData[] = [];
  let redoStack: ImageData[] = [];
  let sel: Selection | null = null;
  let stroke: Stroke | null = null;
  let pan: { center: Point; x: number; y: number } | null = null;
  const touches = new Map<number, Point>();
  let lastTitle = "";

  const win = os.ui.createWindow({ title: "Paint" });

  // ----- elements -----

  const canvas = h("canvas", {
    class: "paint-canvas",
    data: { testid: "paint-canvas" },
    attrs: { "aria-label": "Picture" },
  });
  // pixels get read back from this canvas (PNG encoding, tests), so keep it on the CPU
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Paint needs a 2D canvas.");
  const gridEl = h("div", { class: "paint-grid hidden" });
  const marquee = h("div", { class: "paint-marquee hidden" });
  const cross = h("div", { class: "paint-cross hidden" });
  const stage = h(
    "div",
    { class: "paint-stage" },
    canvas,
    gridEl,
    marquee,
    cross,
  );
  const view = h("div", { class: "paint-view" }, stage);

  const toolButtons = new Map<Tool, HTMLButtonElement>();
  const toolGrid = h("div", {
    class: "paint-tools",
    attrs: { role: "toolbar", "aria-label": "Tools" },
  });
  for (const t of TOOLS) {
    const el = h(
      "button",
      {
        class: "btn stack paint-tool",
        tip: t.label,
        data: { tool: t.id },
        attrs: { type: "button", "aria-label": t.label },
        on: { click: () => pickTool(t.id) },
      },
      icon(t.icon),
    );
    toolButtons.set(t.id, el);
    toolGrid.append(el);
  }

  // desktop options under the tools: brush size and outline/filled
  const brushButtons = new Map<Brush, HTMLElement>();
  const brushRow = h("div", { class: "paint-option-row" });
  for (const b of BRUSHES) {
    const el = h(
      "button",
      {
        class: "btn paint-option",
        tip: `${b} px`,
        attrs: { type: "button", "aria-label": `Brush ${b} px` },
        on: { click: () => setBrush(b) },
      },
      h("span", { class: "paint-dot", style: { width: u(b), height: u(b) } }),
    );
    brushButtons.set(b, el);
    brushRow.append(el);
  }
  const outlineBtn = h(
    "button",
    {
      class: "btn paint-option",
      tip: "Outline",
      attrs: { type: "button", "aria-label": "Outline shapes" },
      on: { click: () => setFilled(false) },
    },
    h("span", { class: "paint-hollow" }),
  );
  const filledBtn = h(
    "button",
    {
      class: "btn paint-option",
      tip: "Filled",
      attrs: { type: "button", "aria-label": "Filled shapes" },
      on: { click: () => setFilled(true) },
    },
    h("span", { class: "glyph square" }),
  );
  const options = h(
    "div",
    { class: "paint-options" },
    brushRow,
    h("div", { class: "paint-option-row" }, outlineBtn, filledBtn),
  );
  const side = h("div", { class: "paint-side" }, toolGrid, options);
  const mainRow = h("div", { class: "paint-main" }, side, view);

  // palette strip
  const fgEl = h("span", { class: "paint-fg" });
  const bgEl = h("span", { class: "paint-bg" });
  const pair = h(
    "button",
    {
      class: "paint-pair",
      tip: "Swap colors",
      attrs: { type: "button", "aria-label": "Swap foreground and background" },
      on: {
        click: () => {
          [fg, bg] = [bg, fg];
          colorsChanged();
        },
      },
    },
    bgEl,
    fgEl,
  );
  const swatches = palette.map((_, i) =>
    h("button", {
      class: "paint-swatch",
      attrs: { type: "button", "aria-label": `Color ${i}` },
      on: {
        click: () => {
          fg = palette[i];
          colorsChanged();
        },
        contextmenu: (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          bg = palette[i];
          colorsChanged();
        },
      },
    }),
  );
  const colors = h(
    "div",
    { class: "paint-colors" },
    pair,
    h("div", { class: "paint-swatches" }, ...swatches),
  );

  const status = { size: h("span"), zoom: h("span"), pos: h("span") };
  const statusBar = h(
    "div",
    { class: "statusbar" },
    status.size,
    status.zoom,
    status.pos,
  );

  win.root.append(h("div", { class: "app paint" }, mainRow, colors, statusBar));

  // ----- palette -----

  async function loadPalette(): Promise<Rgb[]> {
    let list = CLASSIC;
    try {
      const theme = JSON.parse(
        await os.fs.readText(`/etc/themes/${os.sys.theme.get()}.json`),
      ) as {
        palette?: unknown;
      };
      const p = theme.palette;
      if (
        Array.isArray(p) &&
        p.length === 16 &&
        p.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))
      ) {
        list = p as string[];
      }
    } catch {
      // unreadable theme: Classic 16
    }
    return list.map(hexToRgb);
  }

  function slotColor(slot: number, lightest: boolean): Rgb {
    if (slot >= 0 && slot < palette.length) return palette[slot];
    return palette.reduce((best, c) =>
      luminance(c) > luminance(best) === lightest ? c : best,
    );
  }

  function colorsChanged(): void {
    fgEl.style.background = rgbToHex(fg);
    bgEl.style.background = rgbToHex(bg);
    swatches.forEach((el, i) => {
      el.style.background = rgbToHex(palette[i]);
    });
    // colors picked from an opened picture may not be palette slots; those are not remembered
    const f = palette.indexOf(fg);
    const b = palette.indexOf(bg);
    if ((f >= 0 && f !== config.fg) || (b >= 0 && b !== config.bg)) {
      if (f >= 0) config.fg = f;
      if (b >= 0) config.bg = b;
      void saveConfig(os, config);
    }
  }

  async function themeChanged(): Promise<void> {
    const old = palette;
    palette = await loadPalette();
    // the selected colors follow their slots into the new theme
    const f = old.indexOf(fg);
    const b = old.indexOf(bg);
    if (f >= 0) fg = palette[f];
    if (b >= 0) bg = palette[b];
    colorsChanged();
  }

  // ----- picture -----

  function render(): void {
    ctx?.putImageData(doc, 0, 0);
  }

  function snapshot(): ImageData {
    return new ImageData(
      new Uint8ClampedArray(doc.data),
      doc.width,
      doc.height,
    );
  }

  function touch(): void {
    version++;
    dirty = true;
  }

  function pushUndo(): ImageData {
    const snap = snapshot();
    undoStack.push(snap);
    if (undoStack.length > UNDO_DEPTH) undoStack.shift();
    redoStack = [];
    touch();
    return snap;
  }

  function undo(): void {
    endStroke();
    const prev = undoStack.pop();
    if (!prev) return;
    dropSelection();
    redoStack.push(snapshot());
    doc = prev;
    touch();
    render();
    refresh();
  }

  function redo(): void {
    endStroke();
    const next = redoStack.pop();
    if (!next) return;
    dropSelection();
    undoStack.push(snapshot());
    doc = next;
    touch();
    render();
    refresh();
  }

  /** Replaces the picture and forgets history. */
  function setPicture(next: ImageData, file: string | null): void {
    stroke = null;
    sel = null;
    doc = next;
    canvas.width = doc.width;
    canvas.height = doc.height;
    undoStack = [];
    redoStack = [];
    path = file;
    version++;
    dirty = false;
    render();
    applyZoom();
  }

  function blank(w: number, h2: number): ImageData {
    const img = new ImageData(w, h2);
    fillRect(img.data, w, h2, 0, 0, w, h2, bg);
    return img;
  }

  // ----- selection -----

  function dropSelection(): void {
    // a floating region is already drawn into the picture, so dropping it keeps it there
    sel = null;
    showMarquee();
  }

  function showMarquee(): void {
    marquee.classList.toggle("hidden", !sel || sel.w < 1 || sel.h < 1);
    if (!sel) return;
    marquee.style.left = u(sel.x * config.zoom);
    marquee.style.top = u(sel.y * config.zoom);
    marquee.style.width = u(sel.w * config.zoom);
    marquee.style.height = u(sel.h * config.zoom);
  }

  /** Cuts the selected region out so it can be dragged. */
  function lift(s: Selection): void {
    pushUndo();
    s.pixels = copyRegion(doc.data, doc.width, doc.height, s.x, s.y, s.w, s.h);
    fillRect(doc.data, doc.width, doc.height, s.x, s.y, s.w, s.h, bg);
    s.under = new Uint8ClampedArray(doc.data);
    blit(doc.data, doc.width, doc.height, s.pixels, s.w, s.h, s.x, s.y);
  }

  function selectAll(): void {
    endStroke();
    setTool("select");
    sel = {
      x: 0,
      y: 0,
      w: doc.width,
      h: doc.height,
      pixels: null,
      under: null,
    };
    showMarquee();
  }

  function clearSelection(): void {
    endStroke();
    if (!sel) return;
    if (sel.under) {
      // already cut: throw the floating piece away
      doc.data.set(sel.under);
      touch();
    } else {
      pushUndo();
      fillRect(doc.data, doc.width, doc.height, sel.x, sel.y, sel.w, sel.h, bg);
    }
    dropSelection();
    render();
    refresh();
  }

  // ----- tools and view -----

  function isFilled(tool: Tool): boolean {
    return tool === "rect"
      ? config.rectFilled
      : tool === "ellipse"
        ? config.ellipseFilled
        : false;
  }

  function setTool(tool: Tool): void {
    if (tool !== "select") dropSelection();
    config.tool = tool;
    void saveConfig(os, config);
    refresh();
  }

  function pickTool(tool: Tool): void {
    endStroke();
    // tapping the active Rect or Ellipse again switches outline/filled
    if (tool === config.tool && (tool === "rect" || tool === "ellipse"))
      setFilled(!isFilled(tool));
    else setTool(tool);
  }

  function setFilled(v: boolean): void {
    if (config.tool === "rect") config.rectFilled = v;
    else if (config.tool === "ellipse") config.ellipseFilled = v;
    else return;
    void saveConfig(os, config);
    refresh();
  }

  function setBrush(b: Brush): void {
    config.brush = b;
    void saveConfig(os, config);
    refresh();
  }

  function setGrid(v: boolean): void {
    config.grid = v;
    void saveConfig(os, config);
    applyZoom();
  }

  function applyZoom(): void {
    stage.style.width = u(doc.width * config.zoom);
    stage.style.height = u(doc.height * config.zoom);
    gridEl.classList.toggle("hidden", !(config.grid && config.zoom === 4));
    showMarquee();
    buildMenu();
    refresh();
  }

  function chooseZoom(z: Zoom): void {
    config.zoom = z;
    void saveConfig(os, config);
    applyZoom();
  }

  function stepZoom(dir: 1 | -1): void {
    const next = ZOOMS[ZOOMS.indexOf(config.zoom) + dir];
    if (next) chooseZoom(next);
  }

  function refresh(): void {
    for (const [id, b] of toolButtons) {
      const active = id === config.tool;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
      b.toggleAttribute("data-app-focus", active);
    }
    for (const [b, el] of brushButtons)
      el.classList.toggle("pressed", b === config.brush);
    const shape = config.tool === "rect" || config.tool === "ellipse";
    outlineBtn.disabled = filledBtn.disabled = !shape;
    outlineBtn.classList.toggle("pressed", shape && !isFilled(config.tool));
    filledBtn.classList.toggle("pressed", shape && isFilled(config.tool));
    status.size.textContent = `${doc.width}×${doc.height}`;
    status.zoom.textContent = `${config.zoom}x`;
    const title = `${appName(os, "Paint")} - ${path ? baseOf(path) : "untitled"}${dirty ? " *" : ""}`;
    if (title !== lastTitle) {
      lastTitle = title;
      win.setTitle(title);
    }
  }

  // ----- drawing -----

  function point(ev: PointerEvent): Point {
    const r = canvas.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.floor(((ev.clientX - r.left) * doc.width) / r.width),
      y: Math.floor(((ev.clientY - r.top) * doc.height) / r.height),
    };
  }

  function showPos(p: Point | null): void {
    const inside =
      p && p.x >= 0 && p.y >= 0 && p.x < doc.width && p.y < doc.height;
    status.pos.textContent = p && inside ? `x:${p.x} y:${p.y}` : "";
  }

  function showCross(p: Point | null): void {
    cross.classList.toggle("hidden", !p);
    if (!p) return;
    cross.style.left = u(Math.floor(p.x * config.zoom + config.zoom / 2));
    cross.style.top = u(Math.floor(p.y * config.zoom + config.zoom / 2));
  }

  function pick(p: Point, background: boolean): void {
    const c = getPixel(doc.data, doc.width, doc.height, p.x, p.y);
    if (c === null) return;
    if (background) bg = c;
    else fg = c;
    colorsChanged();
  }

  function drawShape(s: Stroke, p: Point): void {
    if (!s.base) return;
    doc.data.set(s.base);
    const { data, width: w, height: ht } = doc;
    if (s.tool === "line")
      line(data, w, ht, s.start.x, s.start.y, p.x, p.y, s.color, config.brush);
    else if (s.tool === "rect")
      rect(
        data,
        w,
        ht,
        s.start.x,
        s.start.y,
        p.x,
        p.y,
        s.color,
        config.rectFilled,
        config.brush,
      );
    else
      ellipse(
        data,
        w,
        ht,
        s.start.x,
        s.start.y,
        p.x,
        p.y,
        s.color,
        config.ellipseFilled,
        config.brush,
      );
  }

  function begin(ev: PointerEvent): void {
    const p = point(ev);
    const right = ev.button === 2;
    const tool = config.tool;
    // the right button draws with the other color
    const color = (tool === "eraser") !== right ? bg : fg;
    const s: Stroke = {
      id: ev.pointerId,
      tool,
      color,
      start: p,
      last: p,
      base: null,
      pushed: false,
      mode: "draw",
      grab: { x: 0, y: 0 },
    };
    stroke = s;
    const { data, width: w, height: ht } = doc;
    switch (tool) {
      case "picker":
        pick(p, right);
        break;
      case "fill": {
        const at = getPixel(data, w, ht, p.x, p.y);
        if (at === null || at === color) break;
        pushUndo();
        s.pushed = true;
        floodFill(data, w, ht, p.x, p.y, color);
        break;
      }
      case "pencil":
      case "eraser":
        pushUndo();
        s.pushed = true;
        line(data, w, ht, p.x, p.y, p.x, p.y, color, config.brush);
        break;
      case "line":
      case "rect":
      case "ellipse":
        s.base = pushUndo().data;
        s.pushed = true;
        drawShape(s, p);
        break;
      case "select":
        if (
          sel &&
          p.x >= sel.x &&
          p.y >= sel.y &&
          p.x < sel.x + sel.w &&
          p.y < sel.y + sel.h
        ) {
          s.mode = "move";
          s.grab = { x: p.x - sel.x, y: p.y - sel.y };
        } else {
          s.mode = "marquee";
          dropSelection();
        }
        break;
    }
    render();
    refresh();
  }

  function clampPoint(p: Point): Point {
    return {
      x: Math.max(0, Math.min(doc.width - 1, p.x)),
      y: Math.max(0, Math.min(doc.height - 1, p.y)),
    };
  }

  function advance(s: Stroke, ev: PointerEvent): void {
    const p = point(ev);
    if (p.x === s.last.x && p.y === s.last.y) return;
    const { data, width: w, height: ht } = doc;
    switch (s.tool) {
      case "picker":
        pick(p, ev.buttons === 2);
        break;
      case "pencil":
      case "eraser":
        line(data, w, ht, s.last.x, s.last.y, p.x, p.y, s.color, config.brush);
        break;
      case "line":
      case "rect":
      case "ellipse":
        drawShape(s, p);
        break;
      case "select":
        if (s.mode === "marquee") {
          const a = clampPoint(s.start);
          const b = clampPoint(p);
          sel = {
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            w: Math.abs(a.x - b.x) + 1,
            h: Math.abs(a.y - b.y) + 1,
            pixels: null,
            under: null,
          };
        } else if (sel) {
          if (!sel.pixels) {
            lift(sel);
            s.pushed = true;
          }
          sel.x = p.x - s.grab.x;
          sel.y = p.y - s.grab.y;
          if (sel.under && sel.pixels) {
            data.set(sel.under);
            blit(data, w, ht, sel.pixels, sel.w, sel.h, sel.x, sel.y);
            // a piece that was already cut adds no undo step
            touch();
          }
        }
        showMarquee();
        break;
      case "fill":
        break;
    }
    s.last = p;
    render();
    if (s.pushed || s.mode === "move") refresh();
  }

  function endStroke(): void {
    if (!stroke) return;
    stroke = null;
    showCross(null);
    refresh();
  }

  /** A second finger arrived: the gesture is a pan, so take back what the first finger drew. */
  function cancelStroke(): void {
    const s = stroke;
    if (!s) return;
    stroke = null;
    showCross(null);
    if (s.pushed) {
      const prev = undoStack.pop();
      if (prev) doc = prev;
    }
    if (s.tool === "select" && (s.mode === "marquee" || s.pushed))
      dropSelection();
    render();
    refresh();
  }

  function centroid(): Point {
    let x = 0;
    let y = 0;
    for (const t of touches.values()) {
      x += t.x;
      y += t.y;
    }
    const n = Math.max(1, touches.size);
    return { x: x / n, y: y / n };
  }

  // Pointer coordinates already include the iframe mapping. Only the host can scale this page.
  function movePicture(s: NonNullable<typeof pan>) {
    const scale = Number(
      document.documentElement.style.getPropertyValue("--scale"),
    );
    const center = centroid();
    const dx = (s.center.x - center.x) / scale;
    const dy = (s.center.y - center.y) / scale;
    s.center = center;
    // another input scrolled the view: go on from there
    if (Math.abs(s.x - view.scrollLeft) > 1) s.x = view.scrollLeft;
    if (Math.abs(s.y - view.scrollTop) > 1) s.y = view.scrollTop;
    // Keep fractional scroll so small steps add up.
    const maxX = view.scrollWidth - view.clientWidth;
    const maxY = view.scrollHeight - view.clientHeight;
    s.x = Math.max(0, Math.min(maxX, s.x + dx));
    s.y = Math.max(0, Math.min(maxY, s.y + dy));
    view.scrollLeft = s.x;
    view.scrollTop = s.y;
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "mouse" && ev.button !== 0 && ev.button !== 2)
      return;
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    if (ev.pointerType === "touch") {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size >= 2) {
        cancelStroke();
        pan = { center: centroid(), x: view.scrollLeft, y: view.scrollTop };
        return;
      }
    }
    if (stroke || pan) return;
    begin(ev);
    if (ev.pointerType !== "mouse") showCross(point(ev));
    showPos(point(ev));
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (touches.has(ev.pointerId))
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pan) {
      movePicture(pan);
      return;
    }
    const p = point(ev);
    showPos(p);
    if (!stroke || stroke.id !== ev.pointerId) return;
    advance(stroke, ev);
    if (ev.pointerType !== "mouse") showCross(p);
  });
  const release = (ev: PointerEvent): void => {
    touches.delete(ev.pointerId);
    if (pan) {
      // keep panning with the remaining finger; drawing starts again with a fresh touch
      if (touches.size) pan.center = centroid();
      else pan = null;
      return;
    }
    if (stroke && stroke.id === ev.pointerId) endStroke();
    if (ev.pointerType !== "mouse") showPos(null);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    if (!stroke) showPos(null);
  });
  canvas.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  });

  // ----- files -----

  /** The canvas's pixels as PNG bytes. */
  function encode(): Promise<Uint8Array> {
    render();
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob)
          return reject(new Error("The picture could not be encoded."));
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
      }, "image/png");
    });
  }

  async function confirmDiscard(): Promise<boolean> {
    if (!dirty) return true;
    return askToSave(os, "Save your picture first?", "Paint", save);
  }

  /** `at`: the version the visitor agreed to replace. */
  async function load(file: string, at: number): Promise<void> {
    const id = ++opens;
    try {
      const st = await os.fs.stat(file);
      if (st.type === "dir") throw new Error(`${file} is a folder`);
      const bytes = await os.fs.readFile(file);
      const bmp = await createImageBitmap(
        new Blob([bytes as BlobPart], { type: "image/png" }),
      );
      try {
        if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE) {
          throw new Error(
            `Paint opens pictures up to ${MAX_SIDE}x${MAX_SIDE}.`,
          );
        }
        // decode on a scratch canvas so a failure leaves the current picture alone
        const scratch = h("canvas", {
          attrs: { width: bmp.width, height: bmp.height },
        });
        const sctx = scratch.getContext("2d");
        if (!sctx) throw new Error("no 2D canvas");
        sctx.imageSmoothingEnabled = false;
        sctx.fillStyle = rgbToHex(bg);
        sctx.fillRect(0, 0, bmp.width, bmp.height);
        sctx.drawImage(bmp, 0, 0);
        // the visitor opened another picture or drew while this one was decoded
        if (at !== version || id !== opens) return;
        setPicture(
          sctx.getImageData(0, 0, bmp.width, bmp.height),
          os.fs.resolve(file),
        );
      } finally {
        bmp.close();
      }
    } catch (err) {
      await os.ui.alert(
        `Could not open ${file}:\n${errorMessage(err)}`,
        "Paint",
      );
    }
  }

  /** False if it failed, or if the picture changed while it was encoded. */
  function write(file: string): Promise<boolean> {
    // one at a time: an older picture must not be written last
    return (saving = saving.then(() => writeNow(file)));
  }

  async function writeNow(file: string): Promise<boolean> {
    try {
      endStroke();
      const at = version;
      const history = undoStack;
      await os.fs.writeFile(file, await encode());
      if (history === undoStack) path = os.fs.resolve(file);
      if (at === version) dirty = false;
      refresh();
      return at === version;
    } catch (err) {
      await os.ui.alert(
        `Could not save ${file}:\n${errorMessage(err)}`,
        "Paint",
      );
      return false;
    }
  }

  async function saveAs(): Promise<boolean> {
    const target = await os.ui.saveFile({
      filters: [".png"],
      defaultName: path ? baseOf(path) : "untitled.png",
    });
    return target ? write(target) : false;
  }

  async function save(): Promise<boolean> {
    return path ? write(path) : saveAs();
  }

  async function open(): Promise<void> {
    if (!(await confirmDiscard())) return;
    const at = version;
    const file = await os.ui.openFile({ filters: [".png"] });
    if (file) await load(file, at);
  }

  function newDialog(): Promise<{ w: number; h: number } | null> {
    return new Promise((resolve) => {
      let choice = SIZES.some((s) => s.id === config.newSize)
        ? config.newSize
        : "320x200";
      let size: { w: number; h: number } | null = null;
      const dlg = os.ui.createWindow({
        title: "New Picture",
        modal: true,
        resizable: false,
        width: 190,
        height: 132,
        minWidth: 160,
        minHeight: 100,
      });
      const accept = () => {
        size = SIZES.find((s) => s.id === choice) ?? null;
        dlg.close();
      };
      const sizes = radioGroup(
        `paint-new-${os.pid}`,
        SIZES.map((s) => ({ value: s.id, label: `${s.w} × ${s.h}` })),
        choice,
        (v) => (choice = v),
      );
      const ok = button("OK", accept, { primary: true });
      const body = h(
        "div",
        { class: "dialog paint-new" },
        h("div", { class: "paint-new-label", text: "Canvas size" }),
        sizes,
        h(
          "div",
          { class: "paint-new-buttons" },
          ok,
          button("Cancel", dlg.close),
        ),
      );
      body.addEventListener("keydown", (ev) => {
        if (
          ev.key === "Enter" &&
          (ev.target as HTMLElement).tagName !== "BUTTON"
        ) {
          ev.preventDefault();
          accept();
        }
      });
      dlg.root.append(body);
      dlg.onClose(() => resolve(size));
      body.querySelector<HTMLInputElement>("input:checked")?.focus();
    });
  }

  async function newPicture(): Promise<void> {
    endStroke();
    if (!(await confirmDiscard())) return;
    const size = await newDialog();
    if (!size) return;
    config.newSize = `${size.w}x${size.h}`;
    void saveConfig(os, config);
    setPicture(blank(size.w, size.h), null);
  }

  async function exportDownload(): Promise<void> {
    try {
      const bytes = await encode();
      const name = path ? baseOf(path) : "untitled.png";
      // spec 004 R13: on the sheet a write to ~/Downloads downloads the bytes,
      // with the host's Download link when the browser does not start it
      await os.fs.writeFile(`~/Downloads/${name}`, bytes);
    } catch (err) {
      await os.ui.alert(
        `Could not export the picture:\n${errorMessage(err)}`,
        "Paint",
      );
    }
  }

  // ----- menu -----

  function buildMenu(): void {
    win.setMenu({
      items: [
        {
          label: "File",
          children: [
            { label: "New…", action: () => void newPicture() },
            { label: "Open…", shortcut: "Ctrl+O", action: () => void open() },
            { label: "Save", shortcut: "Ctrl+S", action: () => void save() },
            { label: "Save As…", action: () => void saveAs() },
            { label: "", separator: true },
            {
              label: "Export to Downloads",
              action: () => void exportDownload(),
            },
            { label: "", separator: true },
            { label: "Close", action: () => win.close() },
          ],
        },
        {
          label: "Edit",
          children: [
            { label: "Undo", shortcut: "Ctrl+Z", action: undo },
            { label: "Redo", shortcut: "Ctrl+Y", action: redo },
            { label: "", separator: true },
            { label: "Select All", shortcut: "Ctrl+A", action: selectAll },
            {
              label: "Clear Selection",
              shortcut: "Del",
              action: clearSelection,
            },
          ],
        },
        {
          label: "View",
          children: [
            ...ZOOMS.map((z) => ({
              label: `Zoom ${z}x`,
              checked: config.zoom === z,
              action: () => chooseZoom(z),
            })),
            {
              label: "Zoom In",
              shortcut: "Ctrl+Plus",
              disabled: config.zoom === 4,
              action: () => stepZoom(1),
            },
            {
              label: "Zoom Out",
              shortcut: "Ctrl+Minus",
              disabled: config.zoom === 1,
              action: () => stepZoom(-1),
            },
            { label: "", separator: true },
            {
              label: "Pixel Grid",
              checked: config.grid,
              disabled: config.zoom !== 4,
              action: () => setGrid(!config.grid),
            },
          ],
        },
        helpMenu(os),
      ],
    });
  }

  // ----- wiring -----

  win.onClose(() => {
    if (forceClose || !dirty) return true;
    // Only this question's own Save leaves a file on the sheet.
    let saved = false;
    void askToSave(
      os,
      "Save your picture before closing?",
      "Paint",
      async () => (saved = await save()),
    ).then((go) => {
      if (go) {
        forceClose = true;
        win.close(saved);
      }
    });
    return false;
  });
  os.bus.subscribe("sys:theme", () => void themeChanged());

  canvas.width = doc.width;
  canvas.height = doc.height;
  colorsChanged();
  render();
  applyZoom();
}
