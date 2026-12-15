import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import type { Locator, Request } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { demoButtons } from "./demo-steps";

async function checkRequests(
  requests: Request[],
  initial: number,
  notes: number,
  run: number,
  origin: string,
  chunks: { js: string; css: string; near: boolean }[],
) {
  const dist = resolve(import.meta.dirname, "../../dist-site");
  const allowed = new Map([["/", "document"]]);
  // Notes and Paint share host chunks. Match the exact files linked by each page.
  const entries = (page: string) => {
    const html = readFileSync(resolve(dist, page, "index.html"), "utf8");
    return [
      ...html.matchAll(
        /<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[\w-]+-[\w-]+\.(js|css))"/g,
      ),
    ].map(
      ([, url, ext]) => [url, ext === "js" ? "script" : "stylesheet"] as const,
    );
  };
  for (const [url, type] of entries(".")) allowed.set(url, type);
  const notesFiles = new Map(entries("apps/notes"));
  for (const file of readdirSync(resolve(dist, "assets"))) {
    if (/\.(ttf|woff2)$/.test(file)) allowed.set("/assets/" + file, "font");
  }
  for (const file of readdirSync(resolve(dist, "stills"))) {
    if (file.endsWith(".jpg")) allowed.set("/stills/" + file, "image");
  }
  const lazyDemos = new Set<string>();
  for (const { js, css, near } of chunks) {
    allowed.set(js, "script");
    allowed.set(css, "stylesheet");
    for (const path of [js, css]) {
      const index = requests.findIndex((r) => r.url() === origin + path);
      expect(index, path).toBeGreaterThanOrEqual(0);
      expect(index < initial, "Near at start: " + path).toBe(near);
      if (!near) lazyDemos.add(path);
    }
  }
  allowed.set("/media/instacad-poster.webp", "image");
  allowed.set("/media/instacad-demo.mp4", "media");
  allowed.set("/media/instacad-demo.webm", "media");
  for (const unit of [
    "swordsman",
    "spearman",
    "hammerman",
    "archer",
    "knight",
    "wizard",
  ])
    allowed.set(`/castlewars/${unit}.png`, "image");

  let bytes = 0;
  const types = new Set<string>();
  for (const [i, request] of requests.entries()) {
    const url = new URL(request.url());
    const type = request.resourceType();
    expect(url.origin, url.href).toBe(origin);
    expect(request.method(), url.href).toBe("GET");
    const path = url.pathname + url.search;
    if (path === "/apps/notes/" || request.frame().parentFrame()) {
      expect(i, "Notes before its press").toBeGreaterThanOrEqual(notes);
      if (path === "/apps/notes/") expect(type).toBe("document");
      else {
        expect(request.frame().url()).toBe(origin + "/apps/notes/");
        expect(
          type === "font" ? allowed.get(path) : notesFiles.get(path),
          url.href,
        ).toBe(type);
      }
      // The sheet may have the font already: the preview then answers 304.
      expect([200, 304], url.href).toContain(
        (await request.response())?.status(),
      );
      continue;
    }
    expect(allowed.get(path), url.href).toBe(type);
    if (type === "media") {
      expect(i, "Video before Run").toBeGreaterThanOrEqual(run);
    } else if (
      i >= initial &&
      !lazyDemos.has(url.pathname) &&
      !/^\/assets\/instrument-sans-latin-600-normal-[\w-]+\.woff2$/.test(
        url.pathname,
      )
    )
      expect(type, "R5 after input: " + url.href).toBe("image");
    types.add(type);
    if (type !== "script" && type !== "stylesheet") continue;
    const response = await request.response();
    expect(response?.ok(), url.href).toBe(true);
    // Playwright returns decoded response bodies. Gzip each transfer separately.
    if (i < initial) bytes += gzipSync(await response!.body()).length;
  }
  console.log(`Initial JS and CSS: ${bytes} bytes gzip (limit 27 KiB)`);
  expect(types).toEqual(
    new Set(["document", "script", "stylesheet", "font", "image", "media"]),
  );
  expect(bytes).toBeLessThanOrEqual(27 * 1024);
}

test("017 R5.a, 018 R8.a, Go/no-go 1: initial assets and requests during use", async ({
  page,
  context,
  browserName,
  baseURL,
  isMobile,
}) => {
  test.skip(browserName !== "chromium", "R5 request audit uses Chromium CDP");
  const origin = new URL(baseURL!).origin;
  const requests: Request[] = [];
  context.on("request", (request) => requests.push(request));
  await context.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  );
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  // 018 Terms: check the rendered start boxes independently of the loader.
  const chunks = await page.evaluate(
    (ids) =>
      ids.map((id) => {
        const win = document.querySelector(`[data-win="${id}"]`)!;
        const { left, top, right, bottom } = win.getBoundingClientRect();
        const { js, css } = win.querySelector<HTMLTemplateElement>(
          ".demo-area > template",
        )!.dataset;
        const near =
          left < 1.5 * innerWidth &&
          right > -innerWidth / 2 &&
          top < 1.5 * innerHeight &&
          bottom > -innerHeight / 2;
        return { id, js: js!, css: css!, near };
      }),
    Object.keys(demoButtons),
  );
  for (const { id, js, css, near } of chunks) {
    expect(js).toMatch(new RegExp(`^/assets/${id}-[\\w-]+\\.js$`));
    expect(css).toMatch(new RegExp(`^/assets/${id}-[\\w-]+\\.css$`));
    if (near)
      await expect(
        page.locator(`[data-win="${id}"] .demo-ready`),
      ).toBeAttached();
  }
  await page.waitForLoadState("networkidle");

  const frame = () => page.evaluate(() => new Promise(requestAnimationFrame));
  const camera = async () => {
    await frame();
    return page.locator("#world").evaluate((el) => el.style.transform);
  };
  const press = (target: Locator, position?: { x: number; y: number }) =>
    isMobile ? target.tap({ position }) : target.click({ position });
  const session = await context.newCDPSession(page);
  async function touch(
    type: "touchStart" | "touchMove" | "touchEnd",
    ...points: number[][]
  ) {
    // 017 T5: model a stationary hold before release so Chrome keeps the next tap.
    await session.send("Input.dispatchTouchEvent", {
      type,
      timestamp: Date.now() / 1000 - (type === "touchEnd" ? 0 : 0.2),
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
    await frame(); // T5: Chrome delivers moves on the next frame.
  }
  async function drag(x: number, y: number) {
    if (isMobile) {
      await touch("touchStart", [x, y]);
      for (const dy of [20, 40, 60]) await touch("touchMove", [x, y + dy]);
      await touch("touchEnd");
    } else {
      for (const dy of [0, 20, 40, 60]) {
        await session.send("Input.dispatchMouseEvent", {
          type: dy ? "mouseMoved" : "mousePressed",
          button: "left",
          buttons: 1,
          x,
          y: y + dy,
          timestamp: Date.now() / 1000 - 0.1,
        });
      }
      await session.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        button: "left",
        x,
        y: y + 60,
      });
    }
  }

  const castle = page.locator('[data-win="castlesiege"]');
  const start = await camera();
  const initial = requests.length;
  await drag(210, 8);
  expect(await camera()).not.toBe(start);
  const bar = (await castle.locator(".bar .t").boundingBox())!;
  await drag(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await expect
    .poll(() => castle.evaluate((el) => el.style.translate))
    .not.toBe("");
  await press(castle.locator(".home"));
  if (isMobile) {
    const before = await camera();
    const { y, height } = (await castle.locator("img").boundingBox())!;
    const mid = y + height / 2;
    await touch("touchStart", [120, mid]);
    await touch("touchStart", [120, mid], [220, mid]);
    await touch("touchMove", [90, mid], [250, mid]);
    await touch("touchEnd");
    expect(await camera()).not.toBe(before);
  }

  for (const ctrlKey of [false, true]) {
    const before = await camera();
    await page.locator("#vp").evaluate((el, ctrlKey) => {
      el.dispatchEvent(new WheelEvent("wheel", { ctrlKey, deltaY: 20 }));
    }, ctrlKey);
    expect(await camera()).not.toBe(before);
  }
  for (const selector of ["#zIn", "#zOut", "#zFit", "#mini"]) {
    const before = await camera();
    await press(
      page.locator(selector),
      selector === "#mini" ? { x: 20, y: 16 } : undefined,
    );
    expect(await camera(), selector).not.toBe(before);
  }

  const toggle = page.locator(".railtoggle");
  if (isMobile) {
    await toggle.tap();
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  }
  async function go(id: string) {
    if (isMobile) await toggle.tap();
    await press(page.locator(`[data-go="${id}"]`));
    const win = page.locator(`[data-win="${id}"]`);
    await expect(win).toBeFocused();
    await expect(win.locator(".demo-ready")).toBeAttached();
    return win;
  }
  if (isMobile) await toggle.tap();
  const notes = requests.length;
  await press(page.locator('[data-go="notes"]'));
  await expect(page.locator('[data-win="notes"] iframe')).toBeFocused();
  for (const [id, selector] of Object.entries(demoButtons)) {
    if (id === "instacad") continue;
    const win = await go(id);
    await press(win.locator(selector));
  }
  // tests/e2e/instacad.spec.ts:127. The poster alone is allowed until Run.
  const recording = await go("instacad");
  await expect(recording.locator("video")).toHaveAttribute(
    "poster",
    "/media/instacad-poster.webp",
  );
  await expect(recording.locator("video[src], video source")).toHaveCount(0);
  // Mark the click itself. Hover and pointerdown still count as before Run.
  let run = Infinity;
  await page.exposeFunction("markRun", () => {
    run = requests.length;
  });
  const button = recording.locator(demoButtons.instacad);
  await button.evaluate((el) => {
    const { markRun } = window as typeof window & {
      markRun: () => Promise<void>;
    };
    el.addEventListener("click", () => markRun(), {
      capture: true,
      once: true,
    });
  });
  await press(button);
  await expect(recording.getByRole("status")).toHaveText("Playing", {
    timeout: 15000,
  });
  if (isMobile) await toggle.tap();
  await press(page.locator("#reset"));
  expect(await camera()).toBe(start);
  for (const role of ["dialog", "region"]) {
    await press(castle.locator(".expand"));
    await expect(castle).toHaveAttribute("role", role);
    await expect(castle).not.toHaveClass(/\bresizing\b/);
  }
  await frame();
  await checkRequests(requests, initial, notes, run, origin, chunks);
});
