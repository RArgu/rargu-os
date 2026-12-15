// Old cases refer to tests/e2e/crawler.spec.ts (006) unless noted.
import type { Locator } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { hideDemo, openDemo, panWhileRunning, toggleDemo } from "./demo-steps";

const STEP = 700;
const CAP = 14;
const NOTICE =
  "Simulated demo. The interactive tool is planned and is not available here.";
const pause = (win: Locator) => win.locator(".bar .cr-pause");
const footer = (win: Locator) => win.locator(".cr-stat");
const stat = (pages: number) => `${pages} pages · precision shown per strategy`;

function snapshot(win: Locator) {
  return win.evaluate((el) => ({
    precision: [...el.querySelectorAll(".col h4 span:last-child")].map(
      (h) => h.textContent,
    ),
    rows: [...el.querySelectorAll(".col ul")].map((ul) =>
      [...ul.querySelectorAll("li")].map(
        (li) => `${li.className === "no" ? "no" : "ok"} ${li.textContent}`,
      ),
    ),
    footer: el.querySelector(".cr-stat")!.textContent,
  }));
}

// 006 R1 lines 236, 247. Count each page independently of crawler-data.ts.
test("018 R1 four columns count every page and keep the newest 14 rows per strategy", async ({
  page,
}) => {
  const win = await openDemo(page, "crawler");
  await expect(win.locator("[data-live], .cover, .done")).toHaveCount(0);
  await expect(win.locator(".col h4 span:first-child")).toHaveText([
    "URL keywords",
    "static sim.",
    "adaptive sim.",
    "LLM judge",
  ]);
  await expect(pause(win)).toHaveAccessibleName("Pause");
  await expect(win.locator(".wfoot")).toContainText("✓ relevant · ✗ rejected");
  const base = await snapshot(win);
  const n = base.rows.map((r) => r.length);
  expect(n).toEqual([7, 5, 6, 7]);
  const ok = base.rows.map(
    (r) => r.filter((row) => row.startsWith("ok ✓")).length,
  );
  const check = (s: typeof base) => {
    expect(s.precision).toEqual(
      n.map((total, i) => `${Math.round(100 * (ok[i] / total))}%`),
    );
    expect(s.footer).toBe(stat(n.reduce((a, b) => a + b, 0)));
  };
  check(base);
  let previous = base;
  for (let step = 1; step <= 66; step++) {
    await page.clock.runFor(STEP);
    const current = await snapshot(win);
    current.rows.forEach((rows, i) => {
      const old = previous.rows[i];
      if (rows[0] === old[0]) {
        expect(rows).toEqual(old);
        return;
      }
      expect(rows[0]).toMatch(/^(ok ✓|no ✗) [01]\.\d\d \S+\/\S+$/);
      expect(rows.slice(1)).toEqual(old.slice(0, CAP - 1));
      if (rows[0].startsWith("ok ✓")) ok[i]++;
      n[i]++;
      expect(rows).toHaveLength(Math.min(n[i], CAP));
    });
    check(current);
    previous = current;
  }
  for (const total of n) expect(total).toBeGreaterThan(CAP);
});

// 006 layout line 267 and R3.a line 323.
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`018 R1 at ${width} × ${height} the lists, notice and footer fit`, async ({
    page,
    isMobile,
  }) => {
    test.skip(
      isMobile
        ? page.viewportSize()!.width !== width
        : width !== 1440 || page.viewportSize()!.width !== 1280,
      "Desktop and 390 px phone",
    );
    await page.setViewportSize({ width, height });
    const win = await openDemo(page, "crawler");
    const note = win.getByText(NOTICE, { exact: true });
    await expect(note).toBeVisible();
    await expect(win.locator(".wfoot")).toBeInViewport({ ratio: 0.99 });
    const sizes = await note.evaluate((n) => {
      const w = n.closest(".sheet-win")!;
      const area = n.closest(".demo-area")!;
      const foot = w.querySelector(".wfoot")!;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      const box = area.getBoundingClientRect();
      const y = r.top + r.height / 2;
      return {
        lists: [...w.querySelectorAll("ul")].map((ul) => ul.offsetHeight),
        after: area.nextElementSibling === foot,
        gap:
          w.clientHeight -
          (foot as HTMLElement).offsetTop -
          (foot as HTMLElement).offsetHeight,
        inside:
          r.left >= box.left &&
          r.right <= box.right &&
          r.top >= box.top &&
          r.bottom <= box.bottom + 0.5,
        onTop: [r.left + 2, r.right - 2].every((x) =>
          n.contains(document.elementFromPoint(x, y)),
        ),
        lines: range.getClientRects().length,
        scroll: [w.scrollTop, area.scrollTop],
      };
    });
    expect(sizes.lists).toEqual([178, 178, 178, 178]);
    expect(sizes.after).toBe(true);
    expect(Math.abs(sizes.gap)).toBeLessThanOrEqual(1);
    expect(sizes.inside).toBe(true);
    expect(sizes.onTop).toBe(true);
    expect(sizes.lines).toBe(1);
    expect(sizes.scroll).toEqual([0, 0]);
  });
}

// 006 R1.b line 299, tests/e2e/compact-demos.spec.ts:292 (direct tap)
// and tests/e2e/data-demos.spec.ts:307 (simulated playback).
test("018 R1, R5 Pause holds all rows, then Resume advances the same stream without fetching data", async ({
  page,
  isMobile,
}) => {
  const data: string[] = [];
  page.on("request", (r) => {
    if (["xhr", "fetch", "eventsource"].includes(r.resourceType()))
      data.push(r.url());
  });
  const win = await openDemo(page, "crawler");
  const button = pause(win);
  const press = () => (isMobile ? button.tap() : button.click());
  await page.clock.runFor(2 * STEP);
  await expect(footer(win)).toHaveText(stat(31));
  await press();
  await expect(button).toHaveAccessibleName("Resume");
  await expect(button).toHaveText("▶");
  const before = await snapshot(win);
  const row = await win.locator("li").first().elementHandle();
  await page.clock.runFor(2000);
  expect(await snapshot(win)).toEqual(before);
  expect(await row!.evaluate((el) => el.isConnected)).toBe(true);
  await press();
  await expect(button).toHaveAccessibleName("Pause");
  await expect(button).toHaveText("❚❚");
  await page.clock.runFor(STEP - 1);
  expect(await snapshot(win)).toEqual(before);
  await page.clock.runFor(1);
  await expect(footer(win)).toHaveText(stat(33));
  expect(data).toEqual([]);
});

// 006 R5.a lines 373, 396 and 412.
for (const reason of ["pan", "tab"] as const) {
  for (const paused of [false, true]) {
    test(`018 R4.a ${reason} retains the rows and ${paused ? "visitor Pause" : "stream position"}`, async ({
      page,
    }) => {
      const win = await openDemo(page, "crawler");
      await page.clock.runFor(STEP);
      await expect(footer(win)).toHaveText(stat(28));
      if (paused) await pause(win).click();
      const before = await snapshot(win);
      const row = await win.locator("li").first().elementHandle();
      await hideDemo(win, reason, true);
      await page.clock.runFor(2000);
      expect(await snapshot(win)).toEqual(before);
      await hideDemo(win, reason, false);
      expect(await snapshot(win)).toEqual(before);
      if (paused) {
        await page.clock.runFor(2000);
        await expect(pause(win)).toHaveAccessibleName("Resume");
        expect(await snapshot(win)).toEqual(before);
        await pause(win).click();
      }
      expect(await row!.evaluate((el) => el.isConnected)).toBe(true);
      await page.clock.runFor(STEP);
      await expect(footer(win)).toHaveText(stat(31));
    });
  }
}

test("018 R4.b Crawler streams during a two-second pan without layout reads", async ({
  page,
}) => {
  const win = await openDemo(page, "crawler");
  await expect(footer(win)).toHaveText(stat(25));
  await panWhileRunning(win);
  await expect(footer(win)).toHaveText(stat(31));
});

// 006 R9.a lines 433-460.
test("018 R5, R9 Space and Enter switch the action, a mouse drag cancels without moving the window", async ({
  page,
}) => {
  const win = await openDemo(page, "crawler");
  const button = pause(win);
  const start = await win.boundingBox();
  await button.focus();
  await page.keyboard.press("Space");
  await expect(button).toBeFocused();
  await expect(button).toHaveAccessibleName("Resume");
  await page.clock.runFor(2 * STEP);
  await expect(footer(win)).toHaveText(stat(25));
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  await expect(button).toHaveAccessibleName("Pause");
  await page.clock.runFor(STEP);
  await expect(footer(win)).toHaveText(stat(28));
  expect(await win.boundingBox()).toEqual(start);
  const camera = () =>
    page.locator("#world").evaluate((el) => el.style.transform);
  const before = await camera();
  const b = (await button.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 40, b.y + b.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await page.clock.runFor(STEP);
  await expect(button).toHaveAccessibleName("Pause");
  await expect(footer(win)).toHaveText(stat(31));
  expect(await camera()).toBe(before);
  expect(await win.boundingBox()).toEqual(start);
});

// tests/e2e/compact-demos.spec.ts:277. Under 018 R5 the next bar drag moves the window.
test("018 R5 cancel releases Pause and the next touch drags the bar without pressing it", async ({
  page,
  isMobile,
}) => {
  test.skip(
    !isMobile || page.viewportSize()!.width !== 390,
    "390 px touch profile",
  );
  const win = await openDemo(page, "crawler");
  const vp = page.locator("#vp");
  const session = await page.context().newCDPSession(page);
  const button = pause(win);
  const b = (await button.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  const start = (await win.boundingBox())!;
  for (const move of [false, true]) {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await expect(vp).toHaveClass(/panning/);
    if (move) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - 40, y }],
      });
      await expect(win).toHaveClass(/\bheld\b/);
    }
    await session.send("Input.dispatchTouchEvent", {
      type: move ? "touchEnd" : "touchCancel",
      touchPoints: [],
    });
    await expect(vp).not.toHaveClass(/panning/);
    await page.clock.runFor(16);
    await expect(button).toHaveAccessibleName("Pause");
    expect((await win.boundingBox())!.x).toBeCloseTo(
      start.x - (move ? 40 : 0),
      0,
    );
  }
});

// tests/e2e/readme-expand.spec.ts:118.
test("018 R6 Expand and Restore keep the lists, Pause and the running stream", async ({
  page,
}) => {
  const win = await openDemo(page, "crawler");
  const ul = await win.locator("ul").first().elementHandle();
  const button = await pause(win).elementHandle();
  await page.clock.runFor(STEP);
  for (const [role, total] of [
    ["dialog", 28],
    ["region", 31],
  ] as const) {
    await toggleDemo(win, role);
    await expect(pause(win)).toBeInViewport({ ratio: 0.99 });
    expect(
      await win.evaluate(
        (el, nodes) =>
          el.querySelector("ul") === nodes.ul &&
          el.querySelector(".bar .cr-pause") === nodes.button,
        { ul, button },
      ),
    ).toBe(true);
    await expect(footer(win)).toHaveText(stat(total));
    await page.clock.runFor(STEP);
  }
  await expect(footer(win)).toHaveText(stat(33));
  await pause(win).click();
  await toggleDemo(win, "dialog");
  await page.clock.runFor(2 * STEP);
  await expect(pause(win)).toHaveAccessibleName("Resume");
  await expect(footer(win)).toHaveText(stat(33));
});

// 006 line 463 and tests/e2e/data-demos.spec.ts:215,259.
for (const when of ["at load", "while streaming", "while paused"]) {
  test(`018 R7 reduced motion ${when} fills every column at once and stops streaming`, async ({
    page,
  }) => {
    if (when === "at load")
      await page.emulateMedia({ reducedMotion: "reduce" });
    const win = await openDemo(page, "crawler");
    if (when !== "at load") {
      await page.clock.runFor(STEP);
      await expect(footer(win)).toHaveText(stat(28));
      if (when === "while paused") await pause(win).click();
      await page.emulateMedia({ reducedMotion: "reduce" });
    }
    await expect(win.locator("li")).toHaveCount(4 * CAP);
    const full = await snapshot(win);
    expect(full.footer).toBe(stat(58));
    for (const rows of full.rows) expect(rows).toHaveLength(CAP);
    if (when !== "while paused") await pause(win).click();
    await expect(pause(win)).toHaveAccessibleName("Resume");
    await pause(win).click();
    await expect(pause(win)).toHaveAccessibleName("Pause");
    await page.clock.runFor(4 * STEP);
    expect(await snapshot(win)).toEqual(full);
    const change = await page.evaluateHandle(() => ({
      done: new Promise<void>((resolve) =>
        matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
          "change",
          () => resolve(),
          { once: true },
        ),
      ),
    }));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await change.evaluate((c) => c.done);
    await page.clock.runFor(STEP);
    await expect(footer(win)).toHaveText(stat(61));
  });
}

// tests/e2e/data-demos.spec.ts:419.
test("018 R7 row and score colors follow live theme changes", async ({
  page,
}) => {
  const win = await openDemo(page, "crawler");
  for (const colorScheme of ["light", "dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    const dark = colorScheme === "dark";
    const dim = dark ? "rgb(194, 195, 199)" : "rgb(95, 87, 79)";
    const yes = win.locator("li:not(.no)").first();
    const no = win.locator("li.no").first();
    await expect(yes).toHaveCSS(
      "color",
      dark ? "rgb(255, 241, 232)" : "rgb(29, 43, 83)",
    );
    await expect(yes.locator("i")).toHaveCSS(
      "color",
      dark ? "rgb(255, 119, 168)" : "rgb(126, 37, 83)",
    );
    await expect(no).toHaveCSS("color", dim);
    await expect(no.locator("i")).toHaveCSS("color", dim);
    await expect(no).toHaveCSS("text-decoration-line", "line-through");
    await expect(win.locator(".note")).toHaveCSS("color", dim);
  }
});

// 006 line 480. 018 R3 leaves the still and its description in place.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("018 R3 the Crawler still and footer show without Pause", async ({
    page,
  }) => {
    await page.goto("/");
    const win = page.locator('[data-win="crawler"]');
    const still = win.locator("picture img");
    await expect(still).toBeVisible();
    await expect(still).toHaveAttribute(
      "alt",
      /Four columns compare precision/,
    );
    await expect(footer(win)).toBeVisible();
    await expect(pause(win)).toHaveCount(0);
  });
});
