// Old cases refer to tests/e2e/insider.spec.ts (006) unless noted.
import type { Locator, Page } from "@playwright/test";
import {
  flagged,
  HOURS,
  insiderMarket,
  SEED,
  SPIKE,
} from "../../site/src/demos/insider-data.ts";
import { expect, test } from "../e2e/helpers";
import { hideDemo, openDemo, panWhileRunning, toggleDemo } from "./demo-steps";

const market = insiderMarket(SEED);
const flags = flagged(market);
const wallets = flags.map(
  (f) => `${f.wallet}$${f.amount}k · ${f.hoursBefore}h before`,
);
const replay = (win: Locator) =>
  win.getByRole("button", { name: "Replay", exact: true });
const list = (win: Locator) =>
  win.locator(".flags > div:visible").allTextContents();
const footer = (win: Locator) => win.locator(".ins-t");
const at = (win: Locator, hour: number) =>
  expect(footer(win)).toHaveText(`t = ${hour}h of 160h`);

type Point = [number, number];
interface Chart {
  draws: number;
  bg: string;
  path: Point[];
  dots: { pos: Point; radius: number; color: string }[];
  labels: { text: string; pos: Point; color: string }[];
}

const plot = (page: Page) =>
  page.evaluate(() => (window as Window & { chart?: Chart }).chart!);

// 006 R2, R10. Record bitmap coordinates without measuring the canvas on a tick.
async function watch(page: Page) {
  await page.addInitScript(() => {
    const chart: Chart = { draws: 0, bg: "", path: [], dots: [], labels: [] };
    Object.assign(window, { chart });
    const proto = CanvasRenderingContext2D.prototype;
    const mine = (ctx: CanvasRenderingContext2D) =>
      ctx.canvas.closest(".ins-demo");
    const pos = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
    ): Point => {
      const p = ctx.getTransform().transformPoint({ x, y });
      return [p.x / devicePixelRatio, p.y / devicePixelRatio];
    };
    const { fillRect, arc, fill, fillText } = proto;
    proto.fillRect = function (x, y, w, h) {
      if (mine(this) && x === 0 && y === 0) {
        chart.draws++;
        chart.bg = String(this.fillStyle);
        chart.path = [];
        chart.dots = [];
        chart.labels = [];
      }
      fillRect.call(this, x, y, w, h);
    };
    for (const op of ["moveTo", "lineTo"] as const) {
      const raw = proto[op];
      proto[op] = function (x, y) {
        if (mine(this)) chart.path.push(pos(this, x, y));
        raw.call(this, x, y);
      };
    }
    proto.arc = function (x, y, r, start, end, ccw) {
      if (mine(this))
        chart.dots.push({
          pos: pos(this, x, y),
          radius: (r * this.getTransform().a) / devicePixelRatio,
          color: "",
        });
      arc.call(this, x, y, r, start, end, ccw);
    };
    proto.fill = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (mine(this)) chart.dots.at(-1)!.color = String(this.fillStyle);
      Reflect.apply(fill, this, args);
    };
    proto.fillText = function (...args) {
      const [text, x, y] = args;
      if (mine(this))
        chart.labels.push({
          text,
          pos: pos(this, x, y),
          color: String(this.fillStyle),
        });
      fillText.apply(this, args);
    };
  });
}

async function open(page: Page) {
  await watch(page);
  return openDemo(page, "insider");
}

const size = (win: Locator) =>
  win.locator("canvas").evaluate((c: HTMLCanvasElement) => ({
    css: [c.clientWidth, c.clientHeight],
    bitmap: [c.width, c.height],
    dpr: devicePixelRatio,
  }));

// 006 lines 355 and 541, at rest before first visibility and first play.
test("018 R4 the near chart stays complete until first seen, then starts at hour zero", async ({
  page,
}) => {
  await watch(page);
  const start = Date.UTC(2026, 11, 14);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const b = document
        .querySelector('[data-win="insider"]')!
        .getBoundingClientRect();
      document.getElementById("vp")!.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: b.left - innerWidth - 20,
          deltaY: b.top - 50,
        }),
      );
    });
  });
  await page.goto("/");
  await page.clock.runFor(16);
  const win = page.locator('[data-win="insider"]');
  await expect(win.locator(".demo-ready")).toBeAttached();
  await expect(win).not.toBeInViewport();
  await at(win, 159);
  expect(await list(win)).toEqual(wallets);
  const full = await plot(page);
  expect(full.path).toHaveLength(10 + HOURS);
  expect(full.dots).toHaveLength(market.trades.length);
  await page.clock.runFor(3000);
  expect(await plot(page)).toEqual(full);
  await page
    .locator("#vp")
    .evaluate((el) =>
      el.dispatchEvent(new WheelEvent("wheel", { deltaX: 40 })),
    );
  await page.clock.runFor(16);
  await expect(win).toBeInViewport();
  await at(win, 0);
  expect(await list(win)).toEqual([]);
  await page.clock.runFor(40);
  await at(win, 2);
});

// 006 R2.a line 369 and R5.a line 613, seeded chart and finished run.
test("018 R1 all prices, trades, radii and highlights match seed 7 and the final drawing stays still", async ({
  page,
}) => {
  const win = await open(page);
  await page.clock.runFor(3200);
  await at(win, 159);
  expect(await list(win)).toEqual(wallets);
  const full = await plot(page);
  const {
    css: [w, h],
  } = await size(win);
  const unit = w / 900;
  const pad = 40 * unit;
  const price = (hour: number): Point => [
    pad + ((w - 2 * pad) * hour) / (HOURS - 1),
    h - pad - market.price[hour] * (h - 2 * pad),
  ];
  function check([x, y]: Point, [ex, ey]: Point) {
    expect(x).toBeCloseTo(ex, 2);
    expect(y).toBeCloseTo(ey, 2);
  }
  expect(full.path).toHaveLength(10 + HOURS);
  for (let i = 0; i < 5; i++) {
    const y = h - pad - (i * (h - 2 * pad)) / 4;
    check(full.path[2 * i], [pad, y]);
    check(full.path[2 * i + 1], [w - pad, y]);
  }
  full.path.slice(10).forEach((p, i) => check(p, price(i)));
  const [normal, hot] = await win.locator("canvas").evaluate((c) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    return ["--chart-dot", "--chart-flag"].map((name) => {
      ctx.fillStyle = getComputedStyle(c).getPropertyValue(name).trim();
      return ctx.fillStyle;
    });
  });
  expect(normal).not.toBe(hot);
  expect(full.dots).toHaveLength(market.trades.length);
  market.trades.forEach((t, i) => {
    const dot = full.dots[i];
    check(dot.pos, price(t.hour));
    expect(dot.radius).toBeCloseTo(2 * Math.sqrt(t.size) * unit, 3);
    expect(dot.color).toBe(
      flags.some((f) => f.wallet === t.wallet) ? hot : normal,
    );
  });
  await page.clock.runFor(3000);
  expect(await plot(page)).toEqual(full);
});

// 006 R2 line 425, R6.a line 640, tests/e2e/data-demos.spec.ts:307.
test("018 R1 Replay after the first flag resets the list and leaves one draw per tick without a data request", async ({
  page,
  isMobile,
}) => {
  const data: string[] = [];
  page.on("request", (r) => {
    if (["xhr", "fetch", "eventsource"].includes(r.resourceType()))
      data.push(r.url());
  });
  const win = await open(page);
  const press = () => (isMobile ? replay(win).tap() : replay(win).click());
  await press();
  await page.clock.runFor(2360);
  expect(await list(win)).toEqual(wallets.slice(0, 1));
  await press();
  const baseline = (await plot(page)).draws;
  let prev = 0;
  for (const ms of [
    0, 40, 1200, 2320, 2360, 2600, 2640, 2840, 2880, 3080, 3120, 3200,
  ]) {
    await page.clock.runFor(ms - prev);
    prev = ms;
    const hour = Math.min(159, ms / 20);
    const n = ms < 2360 ? 0 : 1 + Math.floor((ms - 2360) / 250);
    const draw = await plot(page);
    expect(draw.draws - baseline).toBe(ms / 40);
    await at(win, hour);
    expect(draw.path).toHaveLength(10 + hour + 1);
    expect(draw.labels.some((l) => l.text === "spike")).toBe(hour >= SPIKE);
    expect(await list(win)).toEqual(wallets.slice(0, n));
    await expect(win.locator(".flags .note")).toBeVisible({ visible: n === 0 });
  }
  expect(data).toEqual([]);
});

// 006 R9 line 457 and R9.a lines 666, 674.
test("018 R1, R9 the chart has its summary and a native Replay in the bar with Enter and Space", async ({
  page,
}) => {
  const win = await open(page);
  const canvas = win.getByRole("img", {
    name: "Price chart of an invented market, with its trades",
  });
  await expect(canvas).toHaveAttribute("aria-describedby", "ins-sum");
  await expect(canvas).toHaveAccessibleDescription(
    "Simulated price chart over 160 hours. The price is 21¢ at hour 0 and 23¢ at hour 117. The spike starts at hour 118: 84¢ by hour 123, 88¢ at hour 159. 4 trades flagged: $20k or more in the 14 hours before the spike.",
  );
  const b = replay(win);
  await expect(
    win.locator(".bar button.ins-replay[type=button]"),
  ).toHaveAccessibleName("Replay");
  await expect(win.locator("[data-live], .cover, .done")).toHaveCount(0);
  const before = await win.boundingBox();
  await b.focus();
  for (const key of ["Enter", "Space"]) {
    await page.clock.runFor(3200);
    await at(win, 159);
    await expect(b).toBeFocused();
    await page.keyboard.press(key);
    await at(win, 0);
    expect(await list(win)).toEqual([]);
    await expect(b).toBeFocused();
    expect(await win.boundingBox()).toEqual(before);
  }
});

// 006 R9.a line 691, mouse drag from Replay.
test("018 R5.a a mouse move of 40 px from Replay neither pans, drags nor replays", async ({
  page,
}) => {
  const win = await open(page);
  await page.clock.runFor(3200);
  await at(win, 159);
  const camera = () =>
    page.locator("#world").evaluate((el) => el.style.transform);
  const start = await camera();
  const before = await win.boundingBox();
  const b = (await replay(win).boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator("#vp")).toHaveClass(/\bpanning\b/);
  await page.mouse.move(x - 40, y, { steps: 4 });
  await page.clock.runFor(16);
  await expect(win).not.toHaveClass(/\bheld\b/);
  await page.mouse.up();
  await page.clock.runFor(80);
  await at(win, 159);
  expect(await camera()).toBe(start);
  expect(await win.boundingBox()).toEqual(before);
  await replay(win).click();
  await at(win, 0);
});

// 006 R3.a line 482, both sentences visible during a run and at rest.
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`018 R1 the flags, both caveats and footer fit at ${width} × ${height}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(
      page.viewportSize()!.width !== (isMobile ? 390 : 1280) ||
        !!isMobile !== (width === 390),
      "Desktop and 390 px phone",
    );
    await page.setViewportSize({ width, height });
    const win = await openDemo(page, "insider");
    await replay(win).click();
    const note = win.locator(".ins-demo > .note");
    await expect(note).toContainText(
      "Simulated demo. The interactive tool is planned and is not available here.",
    );
    await expect(note).toContainText(
      "It flags candidates and does not prove insider trading.",
    );
    for (const hour of [0, 159]) {
      if (hour) await page.clock.runFor(3200);
      await at(win, hour);
      await expect(win.locator(".wfoot")).toBeInViewport({ ratio: 0.99 });
      expect(
        await note.evaluate((n) => {
          const area = n.closest(".demo-area")!;
          const r = area.getBoundingClientRect();
          const flags = area.querySelector(".flags")!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(n);
          const text = range.getBoundingClientRect();
          return (
            flags.bottom <= text.top &&
            text.bottom <= r.bottom + 0.5 &&
            text.left >= r.left &&
            text.right <= r.right &&
            !area.scrollTop &&
            !area.closest(".sheet-win")!.scrollTop &&
            [text.top + 3, text.bottom - 3].every((y) =>
              n.contains(document.elementFromPoint(text.left + 3, y)),
            )
          );
        }),
      ).toBe(true);
    }
  });
}

// 006 R5.a lines 548 and 590, off view and hidden tab.
for (const reason of ["pan", "tab"] as const) {
  test(`018 R4.a ${reason} stops all drawing and preserves the hour and flags`, async ({
    page,
  }) => {
    const win = await open(page);
    await replay(win).click();
    await page.clock.runFor(2400);
    await hideDemo(win, reason, true);
    const before = await plot(page);
    await page.clock.runFor(2000);
    await at(win, 120);
    expect(await list(win)).toEqual(wallets.slice(0, 1));
    expect(await plot(page)).toEqual(before);
    await hideDemo(win, reason, false);
    await at(win, 120);
    await page.clock.runFor(40);
    await at(win, 122);
    expect((await plot(page)).draws).toBe(before.draws + 1);
    await page.clock.runFor(800);
    expect(await list(win)).toEqual(wallets);
  });
}

test("018 R4.b Insider draws 50 ticks during a two-second pan without layout or computed color reads", async ({
  page,
}) => {
  const win = await open(page);
  await replay(win).click();
  const baseline = (await plot(page)).draws;
  const styles = await page.evaluateHandle(() => {
    const reads: string[] = [];
    const computed = window.getComputedStyle;
    window.getComputedStyle = function (el, pseudo) {
      if (el.matches(".ins canvas")) reads.push("getComputedStyle");
      return computed.call(this, el, pseudo);
    };
    const read = CSSStyleDeclaration.prototype.getPropertyValue;
    CSSStyleDeclaration.prototype.getPropertyValue = function (name) {
      if (name.startsWith("--chart-")) reads.push(name);
      return read.call(this, name);
    };
    return reads;
  });
  await panWhileRunning(win);
  expect(await styles.jsonValue()).toEqual([]);
  await at(win, 100);
  expect((await plot(page)).draws - baseline).toBe(50);
});

test("018 R6 Expand and Restore keep the canvas, current hour and flags", async ({
  page,
}) => {
  const win = await open(page);
  const canvas = await win.locator("canvas").elementHandle();
  await replay(win).click();
  await page.clock.runFor(2400);
  for (const [role, hour] of [
    ["dialog", 120],
    ["region", 132],
  ] as const) {
    await toggleDemo(win, role);
    expect(
      await win.evaluate(
        (el, node) => el.querySelector("canvas") === node,
        canvas,
      ),
    ).toBe(true);
    await expect(replay(win)).toBeInViewport({ ratio: 0.99 });
    await at(win, hour);
    expect((await plot(page)).path).toHaveLength(10 + hour + 1);
    expect(await list(win)).toEqual(wallets.slice(0, hour === 120 ? 1 : 2));
    await page.clock.runFor(240);
  }
  await at(win, 144);
});

// 006 R10.a line 737. Compare two real display scales.
test("018 R1 DPR 1 and 2 keep the same grid, labels and prices in CSS pixels", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "Desktop");
  const geometry = async (target: Page) => {
    const win = await open(target);
    await target.clock.runFor(3200);
    const { css, bitmap, dpr } = await size(win);
    expect(bitmap).toEqual(css.map((v) => v * dpr));
    const { path, labels } = await plot(target);
    return { css, path, labels };
  };
  const one = await geometry(page);
  const two = await browser.newPage({
    baseURL,
    deviceScaleFactor: 2,
    viewport: page.viewportSize()!,
  });
  try {
    expect(await geometry(two)).toEqual(one);
  } finally {
    await two.close();
  }
});

// 006 R10 line 777. Simulate a display change through the real resolution listener.
test("018 R1 a change of pixel ratio redraws the full chart and rearms the listener", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (q) => {
      const media = match(q);
      if (q.includes("resolution"))
        Object.assign(window, { resolution: media });
      return media;
    };
  });
  const win = await open(page);
  await page.clock.runFor(3200);
  const { css, dpr, bitmap } = await size(win);
  expect(bitmap).toEqual(css.map((v) => v * dpr));
  const full = await plot(page);
  for (const ratio of [dpr === 1 ? 2 : 1, dpr]) {
    await page.evaluate((ratio) => {
      const media = (window as Window & { resolution?: MediaQueryList })
        .resolution!;
      if (!media.media.includes(`${devicePixelRatio}dppx`))
        throw new Error(media.media);
      Object.defineProperty(window, "devicePixelRatio", {
        configurable: true,
        value: ratio,
      });
      media.dispatchEvent(new Event("change"));
    }, ratio);
    expect(await size(win)).toEqual({
      css,
      dpr: ratio,
      bitmap: css.map((v) => v * ratio),
    });
    const chart = await plot(page);
    expect(chart.draws).toBeGreaterThan(full.draws);
    expect(chart.path).toEqual(full.path);
    expect(chart.labels).toEqual(full.labels);
    await at(win, 159);
    expect(await list(win)).toEqual(wallets);
  }
});

// 006 R10 line 751, resize mid-run.
test("018 R4 a resize redraws at the new size without restarting", async ({
  page,
}) => {
  const win = await open(page);
  await replay(win).click();
  await page.clock.runFor(1520);
  await at(win, 76);
  const { dpr } = await size(win);
  await win.locator("canvas").evaluate((el) => (el.style.width = "300px"));
  await expect
    .poll(() => size(win))
    .toEqual({ css: [300, 140], bitmap: [300 * dpr, 140 * dpr], dpr });
  await at(win, 76);
  const draw = await plot(page);
  expect(draw.path).toHaveLength(10 + 77);
  expect(draw.path[1][0]).toBeCloseTo((300 * 860) / 900, 2);
  await page.clock.runFor(40);
  await at(win, 78);
});

// tests/e2e/data-demos.spec.ts:215,244,259, reduced motion and Replay.
for (const when of ["at load", "during play"]) {
  test(`018 R7 reduced motion ${when} ends the chart immediately and Replay stays complete`, async ({
    page,
  }) => {
    if (when === "at load")
      await page.emulateMedia({ reducedMotion: "reduce" });
    const win = await open(page);
    if (when === "during play") {
      await replay(win).click();
      await page.clock.runFor(800);
      await at(win, 40);
      await page.emulateMedia({ reducedMotion: "reduce" });
    }
    await at(win, 159);
    expect(await list(win)).toEqual(wallets);
    const full = await plot(page);
    expect(full.path).toHaveLength(10 + HOURS);
    await replay(win).click();
    await at(win, 159);
    expect(await list(win)).toEqual(wallets);
    await page.clock.runFor(3200);
    expect(await plot(page)).toEqual({ ...full, draws: full.draws + 1 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await replay(win).click();
    await at(win, 0);
  });
}

// tests/e2e/data-demos.spec.ts:419, both directions on a finished chart.
test("018 R7 the theme redraws the idle chart, axes, spike and wallet colors", async ({
  page,
}) => {
  const win = await open(page);
  await page.clock.runFor(3200);
  for (const colorScheme of ["light", "dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    const dark = colorScheme === "dark";
    await expect
      .poll(async () => (await plot(page)).bg)
      .toBe(dark ? "#1d2b53" : "#ffffff");
    const full = await plot(page);
    expect(full.path).toHaveLength(10 + HOURS);
    expect(full.labels.map((l) => l.text)).toEqual([
      "0¢",
      "25¢",
      "50¢",
      "75¢",
      "100¢",
      "spike",
    ]);
    for (const l of full.labels.slice(0, 5))
      expect(l.color).toBe(dark ? "#c2c3c7" : "#5f574f");
    expect(full.labels.at(-1)!.color).toBe(dark ? "#ffa300" : "#ab5236");
    await expect(win.locator(".flags b").first()).toHaveCSS(
      "color",
      dark ? "rgb(255, 119, 168)" : "rgb(126, 37, 83)",
    );
    expect(
      await win
        .locator("canvas")
        .evaluate((c: HTMLCanvasElement) => [
          ...c.getContext("2d")!.getImageData(2, 2, 1, 1).data,
        ]),
    ).toEqual(dark ? [29, 43, 83, 255] : [255, 255, 255, 255]);
    await page.clock.runFor(2000);
    expect(await plot(page)).toEqual(full);
  }
});

// 006 line 823, replaced by the 018 R3 still.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("018 R3 the still describes the spike and four wallets and the footer remains", async ({
    page,
  }) => {
    await page.goto("/");
    const win = page.locator('[data-win="insider"]');
    await expect(win.locator("picture img")).toBeVisible();
    await expect(win.locator("picture img")).toHaveAttribute(
      "alt",
      /simulated price spike and lists four wallets/,
    );
    await expect(win.locator("picture img")).toHaveAccessibleDescription(
      /160 hours.*hour 118.*4 trades flagged: \$20k or more in the 14 hours before the spike/,
    );
    await expect(win.locator(".wfoot")).toContainText("dot size = trade size");
    await expect(win.locator(".ins-replay, canvas")).toHaveCount(0);
  });
});
