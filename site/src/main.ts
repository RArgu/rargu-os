import "./site.css";
import {
  bounds,
  fit,
  glide,
  startView,
  type Camera,
  type Point,
} from "./camera";
import { initMail } from "./email";
import { gestures } from "./gestures";

const vp = document.getElementById("vp")!;
const world = document.getElementById("world")!;
const card = document.getElementById("card")!;
const percent = document.querySelector<HTMLOutputElement>("#zPct")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

// R7: read the generated home data once, without shipping the layout a second time.
const boxes = [...world.querySelectorAll<HTMLElement>("[data-win]")].map(
  ({ style }) => {
    const px = (name: string) => parseFloat(style.getPropertyValue(name));
    return { x: px("--x"), y: px("--y"), w: px("--w"), h: px("--h") };
  },
);

function measure() {
  const w = window.visualViewport?.width ?? innerWidth;
  const h = window.visualViewport?.height ?? innerHeight;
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
  return { w, h, phone, free: { x, y, w: w - x, h: h - y } };
}

function start(signal: AbortSignal) {
  initMail();
  card.classList.add("measuring");
  let view = measure();
  card.classList.remove("measuring");
  const home = () => startView(boxes[0], view.free, view.phone);
  let camera = home();
  let atStart = true;
  let motion: ReturnType<typeof glide>;
  let release = 0;
  let frame = 0;
  let painted: Camera | undefined;

  function schedule() {
    frame ||= requestAnimationFrame(render);
  }

  function render(now: number) {
    frame = 0;
    if (motion) {
      // R15: a preference change finishes the current glide in this frame.
      const time = reduce.matches ? motion.duration : (now - release) / 1000;
      camera = motion.at(time);
      if (time >= motion.duration) motion = undefined;
    }
    const { x, y, z } = camera;
    if (
      painted &&
      painted.x === x &&
      painted.y === y &&
      painted.z === z &&
      !motion
    ) {
      world.style.willChange = "";
      return;
    }
    if (painted) {
      world.style.willChange = "transform";
      schedule(); // Clear the hint on the first idle frame.
    }
    world.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    // R8: keep the grid in screen space, even far from the origin.
    const major = 120 * z;
    vp.style.backgroundPosition = `${x % major}px ${y % major}px`;
    if (painted?.z !== z) {
      const size = (p: number) => `${p}px ${p}px`;
      // Under 8 px apart the minor lines turn the paper into a mesh.
      const minor = 24 * z < 8 ? major : 24 * z;
      vp.style.backgroundSize = [major, major, minor, minor]
        .map(size)
        .join(",");
      percent.value = `${Math.round(z * 100)}%`;
    }
    painted = camera;
  }

  function move(next: Camera) {
    atStart = false;
    motion = undefined;
    camera = next;
    schedule();
  }

  function resize() {
    view = measure();
    if (atStart) {
      camera = home();
      schedule();
    }
  }

  const observer = new ResizeObserver(resize);
  signal.addEventListener("abort", () => observer.disconnect());
  observer.observe(vp);
  observer.observe(card);
  window.visualViewport?.addEventListener("resize", resize, { signal });
  gestures(
    vp,
    {
      get camera() {
        return camera;
      },
      get view() {
        return view;
      },
      move,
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
    },
    signal,
  );
  render(performance.now());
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
