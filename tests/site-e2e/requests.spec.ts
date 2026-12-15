import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import type { Locator, Request } from "@playwright/test";
import { expect, test } from "../e2e/helpers";

async function checkRequests(
  requests: Request[],
  initial: number,
  origin: string,
  lazyDemos: string[],
) {
  const dist = resolve(import.meta.dirname, "../../dist-site");
  const allowed = new Map([["/", "document"]]);
  for (const file of readdirSync(resolve(dist, "assets"))) {
    if (file.endsWith(".js")) allowed.set("/assets/" + file, "script");
    if (file.endsWith(".css")) allowed.set("/assets/" + file, "stylesheet");
    if (/\.(ttf|woff2)$/.test(file)) allowed.set("/assets/" + file, "font");
  }
  for (const file of readdirSync(resolve(dist, "stills"))) {
    if (file.endsWith(".jpg")) allowed.set("/stills/" + file, "image");
  }
  allowed.set("/media/instacad-poster.webp", "image");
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
    expect(allowed.get(url.pathname + url.search), url.href).toBe(type);
    // 018 R3: far demos and the sketch font can start after input.
    if (
      i >= initial &&
      !lazyDemos.includes(url.pathname) &&
      !/^\/assets\/instrument-sans-latin-600-normal-[\w-]+\.woff2$/.test(
        url.pathname,
      )
    )
      expect(type, "R5 after input: " + url.href).toBe("image");
    types.add(type);
    if (type !== "script" && type !== "stylesheet") continue;
    const response = await request.response();
    expect(response?.ok(), url.href).toBe(true);
    bytes += gzipSync(await response!.body()).length;
  }
  console.log(`Initial JS and CSS: ${bytes} bytes gzip (limit 27 KiB)`);
  expect(types).toEqual(
    new Set(["document", "script", "stylesheet", "font", "image"]),
  );
  expect(bytes).toBeLessThanOrEqual(27 * 1024);
}

test("R5.a, Go/no-go 2: initial assets and requests during use", async ({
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
  // 018 R8: Castle Wars is near on all four start views. Include its post-load requests.
  await expect(
    page.locator('[data-win="castlewars"] .demo-ready'),
  ).toBeAttached();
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
    if (type === "touchEnd") await page.waitForTimeout(200); // T5: avoid tap suppression.
    await session.send("Input.dispatchTouchEvent", {
      type,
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
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 60, { steps: 5 });
      await page.waitForTimeout(100); // R6: stop before release to avoid a glide.
      await page.mouse.up();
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
  for (const id of ["instacad", "notes"]) {
    if (isMobile) await toggle.tap();
    await press(page.locator(`[data-go="${id}"]`));
    await expect(page.locator(`[data-win="${id}"]`)).toBeFocused();
  }
  if (isMobile) await toggle.tap();
  await press(page.locator("#reset"));
  expect(await camera()).toBe(start);
  for (const role of ["dialog", "region"]) {
    await press(castle.locator(".expand"));
    await expect(castle).toHaveAttribute("role", role);
    await expect(castle).not.toHaveClass(/\bresizing\b/);
  }
  await frame();
  const lazyDemos = await page
    .locator(
      ':is([data-win="pentimento"], [data-win="insider"], [data-win="instacad"]) .demo-area > template',
    )
    .evaluateAll((templates) =>
      templates.flatMap((t) => [
        t.getAttribute("data-js")!,
        t.getAttribute("data-css")!,
      ]),
    );
  await checkRequests(requests, initial, origin, lazyDemos);
});
