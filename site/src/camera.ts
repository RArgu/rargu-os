export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  w: number;
  h: number;
}

// R6: x and y are the screen coordinates of the sheet origin.
export interface Camera extends Point {
  z: number;
}

const clamp = (z: number) => Math.min(1.6, Math.max(0.1, z));

export function toSheet(c: Camera, p: Point): Point {
  return { x: (p.x - c.x) / c.z, y: (p.y - c.y) / c.z };
}

export function toScreen(c: Camera, p: Point): Point {
  return { x: c.x + p.x * c.z, y: c.y + p.y * c.z };
}

// R6: a pinch can move the midpoint as well as change the scale.
export function zoomAt(
  c: Camera,
  zoom: number,
  from: Point,
  to = from,
): Camera {
  const p = toSheet(c, from);
  const z = clamp(zoom);
  return { x: to.x - p.x * z, y: to.y - p.y * z, z };
}

export function bounds(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

export function fit(box: Box, free: Box, max = 1.6): Camera {
  const z = clamp(Math.min(max, free.w / box.w, free.h / box.h));
  return {
    x: free.x + free.w / 2 - (box.x + box.w / 2) * z,
    y: free.y + free.h / 2 - (box.y + box.h / 2) * z,
    z,
  };
}

export function startView(castle: Box, free: Box, phone: boolean): Camera {
  const inset = phone ? 16 : 24;
  if (!phone && (castle.w + inset > free.w || castle.h + inset > free.h))
    return fit(castle, free, 1);
  const z = phone ? clamp((free.w - 2 * inset) / castle.w) : 1;
  return {
    x: free.x + inset - castle.x * z,
    y: free.y + inset - castle.y * z,
    z,
  };
}

// R6, R15: sample from the release point so a skipped frame cannot change the landing.
export function glide(start: Camera, velocity: Point) {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (speed <= 20) return;
  const tau = 0.18;
  const duration = tau * Math.log(speed / 20);
  function at(seconds: number): Camera {
    const t = Math.max(0, Math.min(seconds, duration));
    const k = tau * (1 - Math.exp(-t / tau));
    return {
      x: start.x + velocity.x * k,
      y: start.y + velocity.y * k,
      z: start.z,
    };
  }
  return { at, duration };
}
