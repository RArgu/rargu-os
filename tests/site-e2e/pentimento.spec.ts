// Old cases refer to tests/e2e/pentimento.spec.ts (005) unless noted.
import type { Locator } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import { hideDemo, openDemo, panWhileRunning, toggleDemo } from "./demo-steps";

const STEP = 550;
const SKETCH = "Sketch of the planned agent CLI · nothing built yet";
const lines = [
  "agent> pull the text in this image onto its own layer",
  "$ pentimento detect-text in.png  → 1 region (22,36 248×48)",
  '$ pentimento layer extract --region 0 --name "SUMMER SALE"',
  "$ pentimento inpaint --layer 0 --region 0",
  "done: 2 layers",
];
const run = (win: Locator) =>
  win.getByRole("button", { name: "Run the agent", exact: true });
const log = (win: Locator) =>
  win.getByRole("group", { name: "Agent commands" });
const layers = (win: Locator) => win.locator(".layers > div");

async function atLine(win: Locator, n: number) {
  expect(await log(win).textContent()).toBe(lines.slice(0, n + 1).join("\n"));
  await expect(layers(win)).toHaveText(
    n >= 2 ? ["◉ Text: SUMMER SALE", "◉ Background"] : ["◉ Background"],
  );
  await expect(win.getByRole("status")).toHaveText(
    n === 4 ? "Sketch done: 2 layers" : "",
  );
}

// 005 R6.a lines 67, 91 and R6.b line 120, including 390 × 844.
test("018 R1 Run shows four commands in order, five lines without scrolling and the sketch notice", async ({
  page,
  isMobile,
}) => {
  const win = await openDemo(page, "pentimento");
  const notice = win.locator(".sketch");
  await expect(win.locator("[data-live], .cover, .done")).toHaveCount(0);
  await expect(notice).toHaveText(SKETCH);
  await expect(win.locator(".wfoot")).toHaveText(SKETCH);
  await atLine(win, 0);
  await expect(notice).toBeVisible();
  if (isMobile) await run(win).tap();
  else await run(win).click();
  for (let n = 1; n <= 4; n++) {
    await page.clock.runFor(STEP - 1);
    await atLine(win, n - 1);
    await page.clock.runFor(1);
    await atLine(win, n);
    await expect(notice).toBeVisible();
  }
  await expect(win.locator(".wfoot")).toBeInViewport({ ratio: 0.99 });
  const fit = await log(win).evaluate((cmd) => {
    const range = document.createRange();
    range.selectNodeContents(cmd);
    const text = range.getBoundingClientRect();
    const box = cmd.getBoundingClientRect();
    const area = cmd.closest(".demo-area")!.getBoundingClientRect();
    return {
      scroll: cmd.scrollHeight - cmd.clientHeight,
      inPanel: text.top >= box.top && text.bottom <= box.bottom,
      inArea: box.bottom <= area.bottom + 0.5,
    };
  });
  expect(fit).toEqual({ scroll: 0, inPanel: true, inArea: true });
  await page.clock.runFor(10 * STEP);
  await atLine(win, 4);
});

test("018 R4 wrapped commands keep the newest line in view", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  const cmd = log(win);
  await cmd.evaluate((el) => (el.style.width = "24ch"));
  await run(win).click();
  for (let n = 1; n <= 4; n++) {
    await page.clock.runFor(STEP);
    await atLine(win, n);
    const { overflow, visible } = await cmd.evaluate((el) => {
      const range = document.createRange();
      const text = el.firstChild!;
      range.setStart(text, text.textContent!.length - 1);
      range.setEndAfter(text);
      const last = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return {
        overflow: el.scrollHeight > el.clientHeight,
        visible:
          last.height > 0 && last.top >= box.top && last.bottom <= box.bottom,
      };
    });
    expect(overflow).toBe(true);
    expect(visible).toBe(true);
  }
});

// 005 R6.a line 102, second press during extract.
test("018 R1 a second Run cancels the previous run and resets the layers", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  await run(win).click();
  await page.clock.runFor(2 * STEP + 200);
  await atLine(win, 2);
  await run(win).click();
  await page.clock.runFor(STEP - 1);
  await atLine(win, 0);
  await page.clock.runFor(1);
  await atLine(win, 1);
  await page.clock.runFor(10 * STEP);
  await atLine(win, 4);
});

// 005 R6 line 137 and tests/e2e/castlewars.spec.ts:444 (styled canvas size).
test("018 R1, R7 the named canvas draws at device resolution in both themes", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  const canvas = win.locator("canvas");
  await expect(canvas).toHaveAccessibleName(
    "Sample image: the words SUMMER SALE over a sunset with hills",
  );
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(win.locator(".sketch")).toHaveCSS(
      "color",
      colorScheme === "dark" ? "rgb(194, 195, 199)" : "rgb(95, 87, 79)",
    );
    await expect(log(win)).toHaveCSS("color", "rgb(0, 228, 54)");
    await expect
      .poll(() =>
        canvas.evaluate((c: HTMLCanvasElement) => {
          const pixel = c
            .getContext("2d")!
            .getImageData(c.width / 2, 2, 1, 1).data;
          return [
            c.width - Math.round(c.clientWidth * devicePixelRatio),
            pixel[3],
          ];
        }),
      )
      .toEqual([0, 255]);
  }
});

// 005 R8 lines 155, 170, including Enter and Space.
test("018 R5, R9 keyboard Run keeps focus and a mouse drag cancels without moving the sheet or window", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  const camera = () =>
    page.locator("#world").evaluate((el) => el.style.transform);
  const position = await win.boundingBox();
  const before = await camera();
  const button = run(win);
  const b = (await button.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await page.clock.runFor(2 * STEP);
  await atLine(win, 0);
  expect(await camera()).toBe(before);
  expect(await win.boundingBox()).toEqual(position);
  await log(win).focus();
  await page.keyboard.press("Tab");
  for (const key of ["Enter", "Space"]) {
    await expect(button).toBeFocused();
    await page.keyboard.press(key);
    await atLine(win, 0);
    await page.clock.runFor(4 * STEP);
    await atLine(win, 4);
    await expect(button).toBeFocused();
    expect(await win.evaluate((el) => el.style.translate)).toBe("");
  }
});

for (const reason of ["pan", "tab"] as const) {
  test(`018 R4.a ${reason} pauses the extract line and preserves its remaining time`, async ({
    page,
  }) => {
    const win = await openDemo(page, "pentimento");
    await run(win).click();
    await page.clock.runFor(2 * STEP + 200);
    await atLine(win, 2);
    const added = win.locator(".layers .new");
    await expect(added).toHaveCSS("animation-name", "pent-pop");
    await hideDemo(win, reason, true);
    await expect(added).toHaveCSS("animation-play-state", "paused");
    await page.clock.runFor(2000);
    await atLine(win, 2);
    await hideDemo(win, reason, false);
    await expect(added).toHaveCSS("animation-play-state", "running");
    // The two wheel frames straddle the pause. One frame counts as visible time.
    const left = STEP - 200 - (reason === "pan" ? 16 : 0);
    await page.clock.runFor(left - 1);
    await atLine(win, 2);
    await page.clock.runFor(1);
    await atLine(win, 3);
    await page.clock.runFor(STEP);
    await atLine(win, 4);
  });
}

test("018 R4.b the sketch adds three lines and draws the text layer during a two-second pan without layout reads", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  await run(win).click();
  await atLine(win, 0);
  await panWhileRunning(win);
  await atLine(win, 3);
});

test("018 R6 Expand and Restore keep the canvas, log and running sketch", async ({
  page,
}) => {
  const win = await openDemo(page, "pentimento");
  const canvas = await win.locator("canvas").elementHandle();
  const cmd = await log(win).elementHandle();
  await run(win).click();
  await page.clock.runFor(STEP + 200);
  let n = 1;
  for (const role of ["dialog", "region"] as const) {
    await toggleDemo(win, role);
    expect(
      await win.evaluate(
        (el, nodes) =>
          el.querySelector("canvas") === nodes.canvas &&
          el.querySelector(".cmd") === nodes.cmd,
        { canvas, cmd },
      ),
    ).toBe(true);
    await expect(run(win)).toBeInViewport({ ratio: 0.99 });
    await atLine(win, n);
    await page.clock.runFor(STEP - 200);
    await atLine(win, ++n);
    await page.clock.runFor(200);
  }
  await page.clock.runFor(STEP);
  await atLine(win, 4);
});

// 005 R6 line 184 and tests/e2e/wip-motion.spec.ts:215,243.
for (const when of ["at load", "during a run", "while hidden"]) {
  test(`018 R7 reduced motion ${when} completes the sketch without animation`, async ({
    page,
  }) => {
    if (when === "at load")
      await page.emulateMedia({ reducedMotion: "reduce" });
    const win = await openDemo(page, "pentimento");
    await run(win).click();
    if (when !== "at load") {
      await page.clock.runFor(STEP);
      await atLine(win, 1);
      if (when === "while hidden") await hideDemo(win, "tab", true);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(win.getByRole("status")).toHaveText("Sketch done: 2 layers");
      if (when === "while hidden") await hideDemo(win, "tab", false);
    }
    await atLine(win, 4);
    await expect(win.locator(".new")).toHaveCSS("animation-name", "none");
    await page.clock.runFor(10 * STEP);
    await atLine(win, 4);
  });
}
