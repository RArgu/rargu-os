// Spec 016: the InstaCAD window and its recording, in the page. Real time:
// the video plays at its own speed (16.8 s), so the checks poll its
// currentTime. Playwright's Chromium (1.63) plays H.264: the MP4 is used;
// the WebM copy is the fallback (tested with the MP4 failing).
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";
import { sheet } from "./sheet-base";

const win = (page: Page) => page.locator('[data-win="instacad"]');
const button = (page: Page) => win(page).locator(".ic-run");
const video = (page: Page) => win(page).locator("video");
const time = (page: Page) =>
  video(page).evaluate((v) => (v as HTMLVideoElement).currentTime);
const paused = (page: Page) =>
  video(page).evaluate((v) => (v as HTMLVideoElement).paused);

/** Opens the sheet and records every request for the window's media. */
async function open(page: Page): Promise<string[]> {
  const requests: string[] = [];
  page.on("request", (r) => {
    const m = /\/sheet\/(instacad-[\w.-]+)/.exec(r.url());
    if (m) requests.push(m[1]);
  });
  await page.goto(sheet());
  await expect(page.locator("#world")).toHaveAttribute("style", /scale\(/);
  return requests;
}

/** The card's link to a window; the view pans there. */
async function go(page: Page, id: string) {
  await page.locator(`[data-go="${id}"]`).click();
  await expect(page.locator(`[data-win="${id}"]`)).toBeInViewport({
    ratio: 0.9,
  });
}

/** Run, then wait until the clip is past `t` seconds. */
async function run(page: Page, t = 0.5) {
  await button(page).click();
  await expect.poll(() => time(page), { timeout: 15_000 }).toBeGreaterThan(t);
}

/** Fakes a hidden or visible tab and sends visibilitychange. */
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test("016 R1.a the window shows the project text, chips and link @live", async ({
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
  await expect(w.locator(".ic-cap")).toHaveText(
    "Reenacted chat · real InstaCAD viewer · no sound",
  );
  // the card lists it fourth, after Pentimento
  await expect(page.locator("#card nav [data-go]").nth(3)).toHaveAttribute(
    "data-go",
    "instacad",
  );
});

test("016 R3.a no window overlaps another at home, all inside the sheet", async ({
  page,
}) => {
  await open(page);
  const homes = await page.$$eval("[data-win]", (all) =>
    all.map((w) => {
      const m = new DOMMatrix(getComputedStyle(w).transform);
      return {
        id: (w as HTMLElement).dataset.win!,
        x: m.e,
        y: m.f,
        w: (w as HTMLElement).offsetWidth,
        h: (w as HTMLElement).offsetHeight,
      };
    }),
  );
  expect(homes).toHaveLength(9);
  for (const a of homes) {
    expect(a.x + a.w, a.id).toBeLessThanOrEqual(3000);
    expect(a.y + a.h, a.id).toBeLessThanOrEqual(1640);
    for (const b of homes) {
      if (a === b) continue;
      const apart =
        a.x + a.w <= b.x ||
        b.x + b.w <= a.x ||
        a.y + a.h <= b.y ||
        b.y + b.h <= a.y;
      expect(apart, `${a.id} vs ${b.id}`).toBe(true);
    }
  }
  // the demo's content fits its area: no overflow under the footer
  const fit = await win(page)
    .locator(".demo-area")
    .evaluate((a) => a.scrollHeight <= a.clientHeight);
  expect(fit).toBe(true);
});

test("016 R5.a nothing loads at start; the poster near the view; the video on Run @live", async ({
  page,
}) => {
  const requests = await open(page);
  await page.waitForLoadState("networkidle");
  expect(requests, "the window is far from the start view").toEqual([]);
  await go(page, "instacad");
  await expect.poll(() => requests).toEqual(["instacad-poster.webp"]);
  await expect(button(page)).toHaveText("▶ Run the agent");
  expect(await paused(page)).toBe(true);
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual(["instacad-poster.webp"]);
  await run(page);
  expect(requests).toContain("instacad-demo.mp4");
  expect(
    await video(page).evaluate((v) => (v as HTMLVideoElement).currentSrc),
  ).toMatch(/instacad-demo\.mp4$/);
  const v = await video(page).evaluate((v) => {
    const m = v as HTMLVideoElement;
    return { muted: m.muted, inline: m.playsInline, controls: m.controls };
  });
  expect(v).toEqual({ muted: true, inline: true, controls: false });
});

test("016 R6.a Pause, Resume, the end and Run again", async ({ page }) => {
  await open(page);
  await go(page, "instacad");
  await run(page);
  await expect(button(page)).toHaveText("❚❚ Pause");
  await expect(win(page).getByRole("status")).toHaveText("Playing");
  await button(page).click();
  await expect(button(page)).toHaveText("▶ Resume");
  const t = await time(page);
  await page.waitForTimeout(500);
  expect(await time(page)).toBe(t);
  await button(page).click();
  await expect.poll(() => time(page)).toBeGreaterThan(t);
  // near the end, then the end
  await video(page).evaluate((v) => {
    const m = v as HTMLVideoElement;
    m.currentTime = m.duration - 0.3;
  });
  await expect(button(page)).toHaveText("↺ Run again", { timeout: 10_000 });
  await expect(win(page).getByRole("status")).toHaveText("Recording ended");
  await button(page).click();
  await expect(button(page)).toHaveText("❚❚ Pause");
  // from the start, and it plays (impl review #7)
  await expect.poll(() => time(page)).toBeLessThan(5);
  const t0 = await time(page);
  await expect.poll(() => time(page)).toBeGreaterThan(t0 + 0.3);
});

test("016 R10.a Enter on Run plays it; the focus stays and the window does not move", async ({
  page,
}) => {
  await open(page);
  await go(page, "instacad");
  const place = () =>
    win(page).evaluate((w) => (w as HTMLElement).style.transform);
  const before = await place();
  await button(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => time(page), { timeout: 15_000 }).toBeGreaterThan(0.3);
  await expect(button(page)).toBeFocused();
  expect(await place()).toBe(before);
});

test("016 R7.a it pauses out of view or in a hidden tab and goes on after", async ({
  page,
}) => {
  await open(page);
  await go(page, "instacad");
  await run(page);
  // out of view: the start window is far away
  await go(page, "castlesiege");
  await expect.poll(() => paused(page)).toBe(true);
  const t = await time(page);
  await page.waitForTimeout(500);
  expect(await time(page)).toBe(t);
  await go(page, "instacad");
  await expect.poll(() => time(page)).toBeGreaterThan(t);
  // a hidden tab
  await hide(page, true);
  await expect.poll(() => paused(page)).toBe(true);
  await hide(page, false);
  await expect.poll(() => paused(page)).toBe(false);
  // a visitor's pause stays
  await button(page).click();
  await go(page, "castlesiege");
  await go(page, "instacad");
  await page.waitForTimeout(300);
  expect(await paused(page)).toBe(true);
  await expect(button(page)).toHaveText("▶ Resume");
});

test.describe("016 R8.a reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("nothing plays by itself; a press on Run plays; a live change pauses it", async ({
    page,
  }) => {
    const requests = await open(page);
    await go(page, "instacad");
    await expect(button(page)).toHaveText("▶ Run the agent");
    await expect.poll(() => requests).toEqual(["instacad-poster.webp"]);
    await page.waitForTimeout(500);
    expect(await paused(page)).toBe(true);
    // a press is the visitor's choice: it plays with reduce on too
    await run(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => paused(page)).toBe(true);
    await expect(button(page)).toHaveText("▶ Resume");
  });
});

test("016 R6.b a failed load shows the message and Try again works", async ({
  page,
  errors,
}) => {
  await open(page);
  await go(page, "instacad");
  await page.route(/\/sheet\/instacad-demo\./, (r) =>
    r.fulfill({ status: 404, body: "" }),
  );
  await button(page).click();
  await expect(win(page).locator(".ic-state")).toHaveText(
    "The recording did not load.",
  );
  await expect(button(page)).toHaveText("↻ Try again");
  await page.unroute(/\/sheet\/instacad-demo\./);
  await run(page);
  // the two failed media requests are the only console errors
  const failed = errors.filter((e) => /status of 404/.test(e));
  expect(failed.length).toBeLessThanOrEqual(2);
  for (const f of failed) errors.splice(errors.indexOf(f), 1);
});

test.describe("016 R4.a without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the state line shows and no media loads", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/sheet/instacad-")) requests.push(r.url());
    });
    await page.goto(sheet());
    await page.waitForLoadState("networkidle");
    await expect(win(page).locator(".ic-state")).toHaveText(
      "The recording needs JavaScript.",
    );
    await expect(button(page)).toBeHidden();
    expect(requests).toEqual([]);
  });
});

test("016 R6.b (Codex #1) the MP4 failing, the WebM copy plays", async ({
  page,
  errors,
}) => {
  await open(page);
  await go(page, "instacad");
  await page.route(/\/sheet\/instacad-demo\.mp4/, (r) =>
    r.fulfill({ status: 404, body: "" }),
  );
  await run(page);
  expect(
    await video(page).evaluate((v) => (v as HTMLVideoElement).currentSrc),
  ).toMatch(/instacad-demo\.webm$/);
  await expect(button(page)).toHaveText("❚❚ Pause");
  const failed = errors.filter((e) => /status of 404/.test(e));
  for (const f of failed) errors.splice(errors.indexOf(f), 1);
});

test.describe("016 R5.a (Codex #4) a wide view", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test("the window is eligible at start: the poster loads, the video does not", async ({
    page,
  }) => {
    const requests = await open(page);
    await expect.poll(() => requests).toEqual(["instacad-poster.webp"]);
    await page.waitForLoadState("networkidle");
    expect(requests).toEqual(["instacad-poster.webp"]);
  });
});

test("016 R7.a (Codex #2, #3) Expand: it plays expanded with its controls in the window; another window expanded pauses it", async ({
  page,
}) => {
  await open(page);
  await go(page, "instacad");
  await win(page).locator(".bar .expand").click();
  await expect(win(page)).toHaveClass(/expanded/);
  await run(page);
  // the Run row and the footer are inside the expanded window
  const fit = await win(page).evaluate((w) => {
    const b = w.getBoundingClientRect();
    return [".ic-run", ".wfoot"].every((s) => {
      const r = w.querySelector(s)!.getBoundingClientRect();
      return r.top >= b.top && r.bottom <= b.bottom + 0.5;
    });
  });
  expect(fit).toBe(true);
  await win(page).locator(".bar .expand").click();
  await expect(win(page)).not.toHaveClass(/expanded/);
  await expect.poll(() => paused(page)).toBe(false);
  // another window expanded covers the page: the clip pauses
  const pent = page.locator('[data-win="pentimento"]');
  await go(page, "pentimento");
  await pent.locator(".bar .expand").click();
  await expect(pent).toHaveClass(/expanded/);
  await expect.poll(() => paused(page)).toBe(true);
});

test("016 R4.b (impl review #4) expanded in a short view (1280 × 400), the Run row stays inside the window", async ({
  page,
}) => {
  await open(page);
  await go(page, "instacad");
  await win(page).locator(".bar .expand").click();
  await expect(win(page)).toHaveClass(/expanded/);
  await page.setViewportSize({ width: 1280, height: 400 });
  const inside = await win(page).evaluate((w) => {
    const b = w.getBoundingClientRect();
    const r = w.querySelector(".ic-run")!.getBoundingClientRect();
    return r.top >= b.top && r.bottom <= b.bottom + 0.5;
  });
  expect(inside).toBe(true);
});
