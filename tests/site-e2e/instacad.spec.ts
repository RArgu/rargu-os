// Old cases refer to tests/e2e/instacad.spec.ts (016). The video uses its own clock.
import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { hideDemo, toggleDemo } from "./demo-steps";
import { countReads } from "./layout-reads";

const win = (page: Page) => page.locator('[data-win="instacad"]');
const button = (page: Page) => win(page).locator(".ic-run");
const video = (page: Page) => win(page).locator("video");
const status = (page: Page) => win(page).getByRole("status");
const time = (page: Page) =>
  video(page).evaluate((v: HTMLVideoElement) => v.currentTime);
const poster = "/media/instacad-poster.webp";
const media = /\/media\/instacad-demo\.(mp4|webm)$/;

function monitor(page: Page) {
  const requests: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/media/")) requests.push(url.pathname);
  });
  return requests;
}

async function go(page: Page, id = "instacad") {
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator(`[data-go="${id}"]`).click();
  const target = page.locator(`[data-win="${id}"]`);
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ ratio: 0.99 });
  if (id === "instacad")
    await expect(target.locator(".demo-ready")).toBeAttached();
}

async function open(page: Page) {
  const requests = monitor(page);
  await page.goto("/");
  await go(page);
  return requests;
}

async function playing(page: Page, after = 0) {
  await expect(status(page)).toHaveText("Playing", { timeout: 15000 });
  await expect(button(page)).toHaveAccessibleName("Pause");
  await expect.poll(() => time(page)).toBeGreaterThan(after);
}

async function run(page: Page) {
  await button(page).click();
  await playing(page);
}

async function idle(page: Page, requests: string[]) {
  await expect(button(page)).toHaveAccessibleName("Run the agent");
  await expect(video(page)).toHaveAttribute("poster", poster);
  await expect(video(page)).toHaveAttribute("preload", "none");
  await expect(video(page)).toHaveJSProperty("paused", true);
  await expect(video(page)).toHaveJSProperty("currentSrc", "");
  await expect(win(page).locator("video[src], video source")).toHaveCount(0);
  expect(requests).toEqual([poster]);
}

// 016 R1.a line 57, R3.a line 90 (content fit).
test("018 R1 project, transcript, controls and footer fit in the sheet window", async ({
  page,
}) => {
  await open(page);
  const w = page.getByRole("region", { name: "InstaCAD" });
  await expect(w).toHaveAttribute("data-win", "instacad");
  await expect(w.locator(".bar .t")).toHaveText(
    "instacad — agent + live viewer",
  );
  await expect(w.locator(".phead h2")).toHaveText("InstaCAD");
  await expect(w.locator(".phead .yr")).toHaveText("2026");
  await expect(w.locator(".status")).toHaveText("In progress");
  await expect(w.locator(".chip")).toHaveText([
    "Python",
    "build123d",
    "MCP",
    "Three.js",
    "JavaScript",
  ]);
  await expect(w.locator(".meta a")).toHaveAttribute(
    "href",
    "https://github.com/ballista-dev/InstaCAD",
  );
  await expect(page.locator("#card nav [data-go]").nth(3)).toHaveAttribute(
    "data-go",
    "instacad",
  );
  await expect(w.locator(".ic-cap")).toHaveText(
    "Reenacted chat · real InstaCAD viewer · no sound",
  );
  await expect(video(page)).toHaveAttribute(
    "aria-label",
    /10-part rover.*print checks.*20 mm longer/,
  );
  await expect(video(page)).toHaveAttribute(
    "aria-describedby",
    "ic-cap ic-desc",
  );
  await expect(video(page)).toHaveAccessibleDescription(
    /rover\.py.*10 parts.*8 printed parts.*get_selection.*100 to 120 mm/,
  );
  await expect(w.locator(".wfoot span")).toHaveText([
    "rover.py · 10 parts · print checks",
    "chassis_length 100 → 120",
  ]);
  await expect(w.locator("[data-live], .cover, .done")).toHaveCount(0);
  await fits(page);
});

async function fits(page: Page) {
  const w = win(page);
  for (const selector of [".ic-run", ".ic-cap", ".wfoot"])
    await expect(w.locator(selector)).toBeInViewport({ ratio: 0.99 });
  expect(
    await w.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const rect = (s: string) => el.querySelector(s)!.getBoundingClientRect();
      const area = rect(".demo-area"),
        foot = rect(".wfoot"),
        bar = rect(".tb"),
        clip = rect("video");
      return (
        clip.height > 0 &&
        clip.top >= area.top &&
        clip.bottom <= bar.top + 0.5 &&
        bar.bottom <= area.bottom + 0.5 &&
        area.bottom <= foot.top + 0.5 &&
        [bar, foot].every(
          (r) =>
            r.left >= box.left &&
            r.right <= box.right + 0.5 &&
            r.bottom <= box.bottom + 0.5,
        )
      );
    }),
  ).toBe(true);
}

// 016 R5.a line 127. Cross Near while the window is still outside the view.
test("018 R3, R8 nothing when far, poster when near, video only after Run", async ({
  page,
  isMobile,
  browserName,
}) => {
  const requests = monitor(page);
  const start = Date.UTC(2026, 11, 14);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document
        .getElementById("vp")!
        .dispatchEvent(new WheelEvent("wheel", { deltaX: -3000 }));
    });
  });
  await page.goto("/");
  await page.clock.runFor(16);
  const distance =
    (await win(page).boundingBox())!.x - 1.5 * page.viewportSize()!.width;
  expect(distance).toBeGreaterThan(0);
  await expect(win(page).locator(".demo-body,.demo-state")).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.clock.resume();
  await page
    .locator("#vp")
    .evaluate(
      (el, deltaX) => el.dispatchEvent(new WheelEvent("wheel", { deltaX })),
      distance + 2,
    );
  await expect(win(page).locator(".demo-ready")).toBeAttached();
  await expect(win(page)).not.toBeInViewport();
  await idle(page, requests);
  await go(page);
  await idle(page, requests);
  if (isMobile) await button(page).tap();
  else await button(page).click();
  await playing(page);
  const v = video(page);
  const src = await v.evaluate(
    (el: HTMLVideoElement) => new URL(el.currentSrc).pathname,
  );
  expect(src).toMatch(media);
  if (browserName === "chromium") expect(src).toBe("/media/instacad-demo.mp4");
  await expect(v.locator("source").first()).toHaveAttribute(
    "src",
    "/media/instacad-demo.mp4",
  );
  await expect(v.locator("source").nth(1)).toHaveAttribute(
    "src",
    "/media/instacad-demo.webm",
  );
  await expect(v).toHaveJSProperty("muted", true);
  await expect(v).toHaveAttribute("playsinline", "");
  if (await v.evaluate((el) => "playsInline" in el))
    await expect(v).toHaveJSProperty("playsInline", true);
  await expect(v).toHaveJSProperty("controls", false);
  test.skip(
    browserName === "webkit" && !requests.some((path) => media.test(path)),
    "WebKit played the video without exposing a media request to Playwright.",
  );
  expect(requests).toContain(src);
});

// 016 R5.a line 301, wide start.
test("018 R8 at 1920 × 1080 the start view loads just the poster", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "Wide desktop");
  await page.setViewportSize({ width: 1920, height: 1080 });
  const requests = monitor(page);
  await page.goto("/");
  await expect(win(page).locator(".demo-ready")).toBeAttached();
  await idle(page, requests);
});

// 016 R6.a line 151.
test("018 R1 Pause, Resume, the end and Run again", async ({ page }) => {
  await open(page);
  await run(page);
  await button(page).click();
  await expect(status(page)).toHaveText("Paused");
  await expect(button(page)).toHaveText("▶ Resume");
  const at = await time(page);
  await expect(video(page)).toHaveJSProperty("paused", true);
  await button(page).click();
  await playing(page, at);
  await video(page).evaluate(
    (v: HTMLVideoElement) => (v.currentTime = v.duration - 0.3),
  );
  await expect(button(page)).toHaveText("↺ Run again", { timeout: 10000 });
  await expect(status(page)).toHaveText("Recording ended");
  await run(page);
  expect(await time(page)).toBeLessThan(5);
});

// 016 R10.a line 179.
test("018 R9 Enter on Run plays with focus and the window in place", async ({
  page,
}) => {
  await open(page);
  const before = await win(page).boundingBox();
  await button(page).focus();
  await page.keyboard.press("Enter");
  await playing(page);
  await expect(button(page)).toBeFocused();
  expect(await win(page).boundingBox()).toEqual(before);
});

// 016 R7.a line 194.
test("018 R4.a leaving the view and hiding the tab pause playback and preserve a visitor pause", async ({
  page,
}) => {
  await open(page);
  await run(page);
  for (const reason of ["pan", "tab"] as const) {
    if (reason === "pan") {
      await go(page, "castlesiege");
      await expect(win(page)).not.toBeInViewport();
    } else await hideDemo(win(page), "tab", true);
    await expect(video(page)).toHaveJSProperty("paused", true);
    await expect(status(page)).toHaveText("Paused");
    const at = await time(page);
    expect(at).toBeGreaterThan(0);
    if (reason === "pan") await go(page);
    else await hideDemo(win(page), "tab", false);
    await playing(page, at);
  }
  await button(page).click();
  await expect(status(page)).toHaveText("Paused");
  const at = await time(page);
  await go(page, "castlesiege");
  await go(page);
  await expect(video(page)).toHaveJSProperty("paused", true);
  await expect(button(page)).toHaveAccessibleName("Resume");
  expect(await time(page)).toBe(at);
});

test("018 R4.b video advances during a two-second pan without layout reads", async ({
  page,
}) => {
  await open(page);
  await run(page);
  const reads = await countReads(page);
  const result = await reads.evaluate(async (log) => {
    const v = document.querySelector("video")!;
    const vp = document.getElementById("vp")!;
    const world = document.getElementById("world")!;
    const x = () => new DOMMatrix(world.style.transform).e;
    const before = x();
    const at = v.currentTime;
    const start = performance.now();
    let dx = 0;
    log.length = 0;
    do {
      const step = Math.ceil((performance.now() - start) / 16) - dx;
      vp.dispatchEvent(new WheelEvent("wheel", { deltaX: step }));
      dx += step;
      await new Promise(requestAnimationFrame);
    } while (performance.now() - start < 2000);
    return {
      reads: log.slice(),
      advance: v.currentTime - at,
      dx,
      moved: before - x(),
    };
  });
  expect(result.reads).toEqual([]);
  expect(result.advance).toBeGreaterThan(0);
  expect(result.dx).toBeGreaterThan(0);
  expect(result.moved).toBeCloseTo(result.dx, 1);
  await expect(win(page)).toBeInViewport();
});

// 016 R8.a line 224, including reduced motion while the rules hold playback.
for (const hidden of [false, true]) {
  test(`018 R7.a reduced motion requires Run and cancels resume ${hidden ? "while hidden" : "during playback"}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const requests = await open(page);
    await idle(page, requests);
    await run(page);
    const change = async (reducedMotion: "reduce" | "no-preference") => {
      const event = await page.evaluateHandle(() => ({
        done: new Promise<void>((resolve) =>
          matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
            "change",
            () => resolve(),
            { once: true },
          ),
        ),
      }));
      await page.emulateMedia({ reducedMotion });
      await event.evaluate((e) => e.done);
    };
    await change("no-preference");
    const v = video(page);
    await v.evaluate((el: HTMLVideoElement) => (el.currentTime = 5));
    await playing(page, 5);
    const before = await time(page);
    if (hidden) await hideDemo(win(page), "tab", true);
    await change("reduce");
    if (hidden) await hideDemo(win(page), "tab", false);
    await expect(v).toHaveJSProperty("paused", true);
    await expect(status(page)).toHaveText("Paused");
    await expect(button(page)).toHaveAccessibleName("Resume");
    const stopped = await time(page);
    expect(stopped).toBeGreaterThanOrEqual(before);
    const events = await v.evaluateHandle((el: HTMLVideoElement) => {
      const log: string[] = [];
      for (const event of ["seeking", "emptied", "play"])
        el.addEventListener(event, () => log.push(event));
      return log;
    });
    await change("no-preference");
    expect(await time(page)).toBe(stopped);
    await change("reduce");
    await button(page).click();
    await playing(page, stopped);
    expect(await events.jsonValue()).toEqual(["play"]);
  });
}

// Windows WebKit can report WebM support from the container alone, even without a VP9 decoder.
async function checkWebM(page: Page) {
  const src = "/media/instacad-demo.webm";
  await expect(await page.request.get(src)).toBeOK();
  const reason = await page.evaluate(async (src) => {
    const probe = document.createElement("video");
    const support = probe.canPlayType('video/webm; codecs="vp09.00.31.08"');
    if (!support) return "canPlayType rejected VP9 Profile 0";
    probe.muted = true;
    probe.playsInline = true;
    probe.style.cssText = "position:fixed;top:0;width:1px";
    document.body.append(probe);
    probe.src = src;
    // Probe the file independently. This build can stall without a media error.
    let timer = 0;
    try {
      return await new Promise<string>((resolve, reject) => {
        timer = window.setTimeout(
          () => resolve(`canPlayType said ${support}, no progress in 5 s`),
          5000,
        );
        probe.ontimeupdate = () => {
          if (probe.videoWidth && probe.currentTime > 0) resolve("");
        };
        probe.onerror = () => {
          const code = probe.error?.code;
          if (
            code === MediaError.MEDIA_ERR_DECODE ||
            code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          )
            resolve("media error " + code);
          else reject(probe.error);
        };
        probe.play().catch((error) => {
          if (error.name === "NotSupportedError") resolve(error.name);
          else reject(error);
        });
      });
    } finally {
      clearTimeout(timer);
      probe.pause();
      probe.removeAttribute("src");
      probe.load();
      probe.remove();
    }
  }, src);
  test.skip(!!reason, `WebKit cannot play the VP9 WebM alone (${reason}).`);
}

// 016 R6.b lines 242, 281. Block both sources, then only MP4.
for (const both of [true, false]) {
  test(`018 R1 ${both ? "a failed recording offers Try again" : "WebM plays if MP4 fails"}`, async ({
    page,
    errors,
    browserName,
  }) => {
    await open(page);
    const v = video(page);
    if (!both && browserName === "webkit") await checkWebM(page);
    // WebKit media can bypass page.route. Use real 404s from the preview server.
    const sources = await v.evaluate((el, both) => {
      const { mp4, webm } = el.dataset;
      el.dataset.mp4 = "/media/missing.mp4";
      if (both) el.dataset.webm = "/media/missing.webm";
      return { mp4, webm };
    }, both);
    if (both) {
      await button(page).click();
      await expect(win(page).locator(".ic-state")).toHaveText(
        "The recording did not load.",
      );
      await expect(status(page)).toHaveText("The recording did not load.");
      await expect(button(page)).toHaveText("↻ Try again");
      await v.evaluate(
        (el, sources) => Object.assign(el.dataset, sources),
        sources,
      );
    }
    await run(page);
    await expect(win(page).locator(".ic-state")).toBeHidden();
    if (!both)
      expect(
        await video(page).evaluate((v: HTMLVideoElement) => v.currentSrc),
      ).toMatch(/instacad-demo\.webm$/);
    const failed = errors.filter((e) => /status of 404/.test(e));
    expect(failed.length).toBeLessThanOrEqual(both ? 2 : 1);
    for (const f of failed) errors.splice(errors.indexOf(f), 1);
  });
}

// 016 R7.a line 311. The site profiles include 761 × 700 and 390 × 844.
test("018 R6 Expand and Restore keep the same playing video, controls and footer", async ({
  page,
}) => {
  await open(page);
  await run(page);
  const v = video(page);
  const original = await v.elementHandle();
  const events = await v.evaluateHandle((el) => {
    const log: string[] = [];
    for (const event of ["emptied", "loadstart", "seeking"])
      el.addEventListener(event, () => log.push(event));
    return log;
  });
  for (const role of ["dialog", "region"] as const) {
    const at = await time(page);
    await toggleDemo(win(page), role);
    expect(await v.evaluate((el, node) => el === node, original)).toBe(true);
    await playing(page, at);
    await fits(page);
    if (role === "dialog") {
      await button(page).click();
      await expect(status(page)).toHaveText("Paused");
      await button(page).click();
      await playing(page, at);
    }
  }
  expect(await events.jsonValue()).toEqual([]);
});

// 016 R7.a line 311, another expanded window.
test("018 R6.a expanding the running chart pauses the visible video until Restore", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "Desktop Fit view");
  await open(page);
  await run(page);
  await page.locator("#zFit").click();
  const chart = page.locator('[data-win="insider"]');
  await expect(chart).toBeInViewport();
  await expect(win(page)).toBeInViewport();
  const replay = chart.locator(".ins-replay");
  await replay.click();
  const hour = chart.locator(".ins-t");
  await expect(hour).not.toHaveText("t = 0h of 160h");
  await playing(page);
  await toggleDemo(chart, "dialog");
  await expect(video(page)).toHaveJSProperty("paused", true);
  const at = await time(page);
  const current = await hour.textContent();
  await expect(hour).not.toHaveText(current!);
  expect(await time(page)).toBe(at);
  await toggleDemo(chart, "region");
  await playing(page, at);
});

// 016 R4.b line 339.
test("018 R6 Run and the footer stay in the popover after resize to 1280 × 400", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width !== 1280, "Short desktop");
  await open(page);
  await toggleDemo(win(page), "dialog");
  await page.setViewportSize({ width: 1280, height: 400 });
  await expect(win(page)).toHaveCSS("height", "400px");
  await fits(page);
});

// 016 R4.a line 266. 018 R3 keeps the still in place.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("018 R3 the still describes the rover and no recording media loads", async ({
    page,
  }) => {
    const requests = monitor(page);
    await page.goto("/");
    const still = win(page).locator("picture img");
    await expect(still).toBeVisible();
    await expect(still).toHaveAttribute(
      "alt",
      /3D rover with a 120 mm chassis/,
    );
    await expect(still).toHaveAccessibleDescription(
      /rover\.py.*10 parts.*8 printed parts.*get_selection.*100 to 120 mm/,
    );
    await expect(button(page)).toHaveCount(0);
    await expect(video(page)).toHaveCount(0);
    expect(requests).toEqual([]);
  });
});
