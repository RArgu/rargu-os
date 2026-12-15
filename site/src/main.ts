import "./site.css";
import {
  bounds,
  fit,
  glide,
  startView,
  type Camera,
  type Point,
} from "./camera";
import { demos } from "./demos";
import { initMail } from "./email";
import { expand } from "./expand";
import { gestures, type Sheet } from "./gestures";
import { liveAreas } from "./live";
import { minimap } from "./minimap";
import { panel } from "./panel";
import { windowBoxes, windows, type Win } from "./windows";

const vp = document.getElementById("vp")!;
const world = document.getElementById("world")!;
const card = document.getElementById("card")!;
const mini = document.getElementById("mini")!;
const percent = document.querySelector<HTMLOutputElement>("#zPct")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

const boxes = windowBoxes(world);

function measure() {
  const visible = window.visualViewport;
  const w = visible?.width ?? innerWidth;
  const h = visible?.height ?? innerHeight;
  // R10: browser bars can change the visible edges without a layout resize.
  const style = document.documentElement.style;
  style.setProperty("--view-right", `${w + (visible?.offsetLeft ?? 0)}px`);
  style.setProperty("--view-bottom", `${h + (visible?.offsetTop ?? 0)}px`);
  const phone = matchMedia("(max-width: 760px)").matches;
  const x = phone ? 0 : card.getBoundingClientRect().right + 24;
  let y = 24;
  if (phone) {
    // R6: use the folded bar even when the panel is open.
    const css = getComputedStyle(card);
    y =
      card.querySelector(".railtop")!.getBoundingClientRect().bottom +
      parseFloat(css.paddingBottom) +
      parseFloat(css.borderBottomWidth);
  }
  const free = { x, y, w: w - x, h: h - y };
  const start = startView(boxes[0].home, free, phone);
  // R9.f: 44 sheet px at the 360 px start zoom would be only 23.28 CSS px.
  const touchSize = phone ? Math.max(44, Math.ceil(24 / start.z)) : 44;
  world.style.setProperty("--bar-zoom", String(touchSize / 44));
  const barHeight = matchMedia("(pointer: coarse)").matches ? touchSize : 33;
  return {
    w,
    h,
    free,
    start,
    barHeight,
    mini: mini.getBoundingClientRect(),
    mapbox: mini.parentElement!.getBoundingClientRect(),
  };
}

function start(signal: AbortSignal) {
  initMail();
  card.classList.add("measuring");
  let view = measure();
  card.classList.remove("measuring");
  let camera = view.start;
  let atStart = true;
  let motion: ReturnType<typeof glide>;
  const pressed = new Set<HTMLElement>();
  let builtZ = camera.z;
  let release = 0;
  let frame = 0;
  let painted: Camera | undefined;
  let gridPosition = "";
  let refreshMap = false;
  const pendingControls = new Set<Win>();

  // Go/no-go 1: only the focused element needs the zoomed ring width.
  function updateRing() {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || !world.contains(el)) return;
    const ring = `${Math.ceil(2 / camera.z)}px`;
    if (el.style.getPropertyValue("--ring") !== ring)
      el.style.setProperty("--ring", ring);
  }
  world.addEventListener("focusin", updateRing, { signal });

  function schedule() {
    frame ||= requestAnimationFrame(render);
  }

  function refresh() {
    refreshMap = true;
    schedule();
  }

  function render(now: number) {
    frame = 0;
    if (motion) {
      // R15: a preference change finishes the current glide in this frame.
      const time = reduce.matches ? motion.duration : (now - release) / 1000;
      camera = motion.at(time);
      if (time >= motion.duration) motion = undefined;
    }
    const moved = wins.render(now);
    const { x, y, z } = camera;
    const changed = painted?.x !== x || painted.y !== y || painted.z !== z;
    if (changed || moved) checkDemos?.();
    if (changed || moved || refreshMap) {
      map.draw();
      mark();
      refreshMap = false;
    }
    if (motion) schedule();
    else if (!pressed.size && (z !== builtZ || pendingControls.size)) {
      if (changed || moved) schedule();
      else {
        // 018 R9, 017 R7: a demo may finish loading in the middle of a gesture.
        for (const win of pendingControls) cacheControls(win);
        pendingControls.clear();
        if (z !== builtZ) {
          // Approach 4: one frame without the hint sharpens text at the settled zoom.
          builtZ = z;
          world.style.willChange = "";
          requestAnimationFrame(() => {
            world.style.willChange = "transform";
          });
        }
      }
    }
    if (!changed) return;
    world.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    // R8: keep the grid in screen space, even far from the origin.
    const major = 120 * z;
    const position = `${x % major}px ${y % major}px`;
    if (position !== gridPosition) {
      vp.style.backgroundPosition = position;
      gridPosition = position;
    }
    if (painted?.z !== z) {
      updateRing();
      const size = (p: number) => `${p}px ${p}px`;
      // Under 8 px apart the minor lines turn the paper into a mesh.
      const minor = 24 * z < 8 ? major : 24 * z;
      vp.style.backgroundSize = [major, major, minor, minor]
        .map(size)
        .join(",");
      const label = `${Math.round(z * 100)}%`;
      if (percent.value !== label) percent.value = label;
    }
    painted = camera;
  }

  function move(next: Camera) {
    if (sheet.expanded) return;
    atStart = false;
    motion = undefined;
    camera = next;
    schedule();
  }

  // R7, R2-2: cache control boxes in sheet pixels for keyboard moves.
  function cacheControls({ el, controls, w }: Win) {
    if (el.hasAttribute("popover")) return;
    const outer = el.getBoundingClientRect();
    const scale = w / outer.width;
    controls.clear();
    for (const control of el.querySelectorAll("button, a, [tabindex]")) {
      const r = control.getBoundingClientRect();
      controls.set(control, {
        x: (r.x - outer.x) * scale,
        y: (r.y - outer.y) * scale,
        w: r.width * scale,
        h: r.height * scale,
      });
    }
  }

  function resize() {
    const previous = view;
    view = measure();
    for (const win of boxes) cacheControls(win);
    if (atStart) camera = view.start;
    checkDemos?.();
    if (
      view.w !== previous.w ||
      view.h !== previous.h ||
      view.mini.width !== previous.mini.width ||
      view.mini.height !== previous.mini.height
    )
      refresh();
    else if (atStart) schedule();
  }

  const observer = new ResizeObserver(resize);
  signal.addEventListener("abort", () => observer.disconnect());
  observer.observe(vp);
  observer.observe(card);
  observer.observe(mini);
  window.visualViewport?.addEventListener("resize", resize, { signal });
  const sheet: Sheet = {
    expanded: false,
    schedule,
    get camera() {
      return camera;
    },
    get view() {
      return view;
    },
    move,
    press(target) {
      sheet.stop();
      pressed.add(target);
    },
    release(target) {
      if (
        pressed.delete(target) &&
        (camera.z !== builtZ || pendingControls.size)
      )
        schedule();
    },
    stop() {
      motion = undefined;
    },
    fit() {
      move(fit(bounds(boxes), view.free));
    },
    flick(velocity: Point) {
      if (reduce.matches) return;
      motion = glide(camera, velocity);
      release = performance.now();
      if (motion) schedule();
    },
  };
  const wins = windows(boxes, sheet, signal);
  const checkDemos = demos(
    boxes,
    sheet,
    (win) => {
      pendingControls.add(win);
      schedule();
    },
    signal,
  );
  const live = liveAreas(boxes, sheet, signal);
  const cancel = gestures(vp, sheet, wins, live, signal);
  const map = minimap(mini, boxes, sheet, refresh, signal);
  function stopInput() {
    cancel();
    map.release();
    sheet.stop();
  }
  expand(boxes, sheet, stopInput, reduce, signal, wins.reveal);
  const mark = panel(
    card,
    boxes,
    sheet,
    (win) => {
      stopInput();
      if (win) wins.go(win);
      else {
        wins.reset();
        move(view.start);
        atStart = true;
      }
    },
    signal,
  );
  render(performance.now());
  world.style.willChange = "transform";
}

// R3: failed setup must leave native scrolling and the column intact.
const startup = new AbortController();
try {
  start(startup.signal);
  document.documentElement.classList.add("sheet");
} catch (error) {
  startup.abort();
  card.classList.remove("measuring");
  world.style.transform = "";
  throw error;
}
