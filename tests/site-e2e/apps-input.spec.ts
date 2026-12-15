import { camera, swipeCover } from "./app-steps";
import type { Locator, Page } from "@playwright/test";
import { input } from "../../site/apps/host/input";
import { expect, test } from "../e2e/helpers";

const win = (page: Page, id = "notes") => page.locator(`[data-win="${id}"]`);
const frame = (page: Page, id = "notes") => win(page, id).locator("iframe");
const text = (page: Page) => frame(page).contentFrame().locator("textarea");
const tick = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));

async function open(page: Page, motion = false) {
  await page.emulateMedia({
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await tick(page);
}

async function start(page: Page, id = "notes") {
  const button = win(page, id).locator(".app-state button");
  await button.focus();
  await tick(page);
  await button.press("Enter");
  await expect(frame(page, id)).toBeFocused();
  const app = frame(page, id).contentFrame();
  await expect(app.locator("[data-app-focus]")).toBeFocused();
  return app;
}

// Serve a canvas between two buttons and a native dialog. Run the real page input code.
async function canvasPage(page: Page) {
  await page.route("/apps/paint/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html data-state="ready"><style>
      html { touch-action:none } body { margin:0 } canvas { display:block;width:100%;height:70vh }
      </style><body><button id="options">Options</button>
      <canvas tabindex="0" data-app-focus data-log=""></canvas>
      <button id="last">Last</button>
      <dialog><button id="level">Level</button><button id="easy" hidden>Easy</button></dialog>
      <script>
        const post = data => parent.postMessage(data, location.origin);
        (${input.toString()})(post, new AbortController().signal);
        const pad = document.querySelector("canvas"), dialog = document.querySelector("dialog");
        for (const name of ["pointerdown","pointermove","pointercancel","pointerup"])
          pad.addEventListener(name, e => {
            if (e.pointerType === "touch") pad.dataset.log += name.slice(7) + e.pointerId + " ";
          });
        const options = document.querySelector("#options"), level = document.querySelector("#level"), easy = document.querySelector("#easy");
        options.onclick = () => dialog.showModal();
        level.onclick = () => { easy.hidden = false; easy.focus() };
        easy.onkeydown = e => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          easy.hidden = true;
          level.focus();
        };
        dialog.oncancel = e => { e.preventDefault(); dialog.remove(); options.focus() };
        addEventListener("message", e => { if (e.data.type === "focus") pad.focus() });
        post({ type:"ready" });
      </script>`,
    }),
  );
}

async function center(el: Locator): Promise<[number, number]> {
  const b = (await el.boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
}

async function paper(page: Page) {
  return page.evaluate(() => {
    for (let y = 8; y < innerHeight; y += 16)
      for (let x = 12; x < innerWidth - 105; x += 16) {
        const hit = document.elementFromPoint(x, y);
        if (hit?.id === "vp" || hit?.id === "world") return [x, y];
      }
    throw new Error("No bare paper");
  });
}

async function pan(page: Page, check?: () => Promise<void>) {
  const before = await camera(page);
  const [x, y] = await paper(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y, { steps: 4 });
  await check?.();
  await page.mouse.up();
  const after = await camera(page);
  return after.x - before.x;
}

// host-input.spec.ts R18.a and R18 Writer: a drag and an ordinary wheel stay in the app.
test("019 R8.a pressing in Notes raises its window, dragging and scrolling stay inside", async ({
  page,
}) => {
  await open(page);
  await start(page);
  const editor = text(page);
  await editor.fill("a long line of selectable text\n".repeat(80));
  await editor.evaluate((el) => (el.scrollTop = 0));
  const other = win(page, "music");
  // A press on the other still raises it without navigating away from Notes.
  await other.locator(".demo-area").dispatchEvent("pointerdown", {
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
  });
  const above = () =>
    win(page).evaluate(
      (el) =>
        Number(getComputedStyle(el).zIndex) >
        Number(
          getComputedStyle(document.querySelector('[data-win="music"]')!)
            .zIndex,
        ),
    );
  expect(await above()).toBe(false);
  const before = await camera(page);
  const box = await win(page).boundingBox();
  const [x, y] = await center(frame(page));
  await page.mouse.move(x - 20, y);
  await page.mouse.down();
  await expect.poll(above).toBe(true);
  await page.mouse.move(x + 20, y, { steps: 4 });
  await page.mouse.up();
  await page.mouse.wheel(0, 180);
  await expect
    .poll(() => editor.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await camera(page)).toEqual(before);
  expect(await win(page).boundingBox()).toEqual(box);
});

// sheet.spec.ts R5.a and R5.d: anchor each zoom at the pointer and count a pinch only once.
for (const z of [0.6, 1]) {
  test(`019 R8.a wheel and WebKit gesture zoom at the iframe pointer at ${z}`, async ({
    page,
  }) => {
    await open(page);
    await start(page);
    const browser = () =>
      page.evaluate(() => [
        innerWidth,
        devicePixelRatio,
        visualViewport!.scale,
      ]);
    const original = await browser();
    const initial = await camera(page);
    const [cx, cy] = await center(frame(page));
    await page.locator("#vp").evaluate(
      (el, { deltaY, cx, cy }) => {
        el.dispatchEvent(
          new WheelEvent("wheel", {
            ctrlKey: true,
            deltaY,
            clientX: cx,
            clientY: cy,
          }),
        );
      },
      { deltaY: -100 * Math.log(z / initial.z), cx, cy },
    );
    expect((await camera(page)).z).toBeCloseTo(z, 4);
    const event = (type: string, scale = 1) =>
      text(page).evaluate(
        (el, { type, scale }) => {
          const data = {
            bubbles: true,
            cancelable: true,
            clientX: 101,
            clientY: 89,
          };
          const e = type.startsWith("gesture")
            ? Object.assign(new MouseEvent(type, data), { scale })
            : new WheelEvent("wheel", {
                ...data,
                ctrlKey: type === "Ctrl",
                metaKey: type === "Command",
                deltaY: -100 * Math.log(scale),
              });
          return !el.dispatchEvent(e) && e.defaultPrevented;
        },
        { type, scale },
      );
    for (const type of ["Ctrl", "Command", "gesturechange"]) {
      const before = await camera(page);
      const box = (await frame(page).boundingBox())!;
      const x = box.x + 101 * z,
        y = box.y + 89 * z;
      const gesture = type === "gesturechange";
      if (gesture) {
        expect(await event("gesturestart")).toBe(true);
        expect(await event("Ctrl", 1.25)).toBe(true);
      }
      for (const factor of [1.25, 1]) {
        expect(
          await event(type, gesture ? factor : factor === 1 ? 0.8 : factor),
        ).toBe(true);
        await expect
          .poll(async () => (await camera(page)).z)
          .toBeCloseTo(z * factor, 4);
        const after = await camera(page);
        expect(
          Math.abs(after.x + (x - before.x) * factor - x),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(after.y + (y - before.y) * factor - y),
        ).toBeLessThanOrEqual(1);
      }
      if (gesture) expect(await event("gestureend")).toBe(true);
    }
    expect(await browser()).toEqual(original);
  });
}

// Codex review 019, finding 8: a drag makes the iframe deaf, so the sheet gets the wheel over the app.
test("019 R8.a Ctrl + wheel over an app during a window drag zooms nothing", async ({
  page,
}) => {
  await open(page);
  await start(page);
  const [x, y] = await center(win(page).locator(".bar"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 20, { steps: 3 });
  const before = await camera(page);
  const prevented = await win(page)
    .locator(".demo-area")
    .evaluate(
      (el) =>
        !el.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
            deltaY: -50,
          }),
        ),
    );
  expect(prevented).toBe(true);
  expect(await camera(page)).toEqual(before);
  await page.mouse.up();
});

// Codex review 019, round 2, finding 6: the minimap and WebKit gestures follow the same rule.
test("019 R8.a wheel and gesture over an app during a minimap drag zoom nothing", async ({
  page,
}) => {
  await open(page);
  await start(page);
  const [x, y] = await center(page.locator("#mini"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator("#vp")).toHaveClass(/\bpanning\b/);
  const before = await camera(page);
  const prevented = await win(page)
    .locator(".demo-area")
    .evaluate((el) => {
      const init = { bubbles: true, cancelable: true, ctrlKey: true };
      return [
        new WheelEvent("wheel", { ...init, deltaY: -50 }),
        Object.assign(new MouseEvent("gesturestart", init), { scale: 1 }),
      ].map((e) => !el.dispatchEvent(e));
    });
  expect(prevented).toEqual([true, true]);
  expect(await camera(page)).toEqual(before);
  await page.mouse.up();
});

// compact-host.spec.ts R21: the next contact cannot pan or press a second app.
test("019 R8.b the last app pointer releases the paper and other frames, including cancel", async ({
  page,
}) => {
  await canvasPage(page);
  await open(page);
  await start(page);
  const pad = (await start(page, "paint")).locator("canvas");
  const paint = frame(page, "paint");
  const pointer = (type: string, id: number) =>
    pad.dispatchEvent(type, {
      pointerType: "touch",
      pointerId: id,
      isPrimary: id === 11,
    });
  await pointer("pointerdown", 11);
  await expect(paint).toHaveClass(/\bpressed\b/);
  await pointer("pointerdown", 12);
  await expect(frame(page)).toHaveCSS("pointer-events", "none");
  await expect(paint).toHaveCSS("pointer-events", "auto");
  const before = await camera(page);
  expect(await pan(page)).toBe(0);
  await pointer("pointermove", 11);
  await pointer("pointerup", 11);
  expect(await pan(page)).toBe(0);
  await pointer("pointermove", 12);
  expect(await camera(page)).toEqual(before);
  await pointer("pointercancel", 12);
  await expect(pad).toHaveAttribute(
    "data-log",
    "down11 down12 move11 up11 move12 cancel12 ",
  );
  await expect(paint).not.toHaveClass(/\bpressed\b/);
  expect(
    await pan(page, async () => {
      await expect(paint).toHaveCSS("pointer-events", "none");
    }),
  ).toBeCloseTo(100, 1);
  await expect(paint).toHaveCSS("pointer-events", "auto");
  await pointer("pointerdown", 11);
  await expect(paint).toHaveClass(/\bpressed\b/);
  await pointer("pointerup", 11);
  await expect(paint).not.toHaveClass(/\bpressed\b/);
  expect(await pan(page)).toBeCloseTo(100, 1);
});

// host-input.spec.ts R21: interrupted strokes release the sheet, even without pointerup.
for (const loss of ["blur", "hidden", "removed"]) {
  test(`019 R8.b ${loss} releases a lost press`, async ({ page }) => {
    await open(page);
    await start(page);
    await text(page).dispatchEvent("pointerdown", {
      pointerType: "touch",
      pointerId: 7,
    });
    await expect(frame(page)).toHaveClass(/\bpressed\b/);
    expect(await pan(page)).toBe(0);
    if (loss === "removed") await frame(page).evaluate((el) => el.remove());
    else if (loss === "blur")
      await text(page).evaluate(() => window.dispatchEvent(new Event("blur")));
    else
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        Reflect.deleteProperty(document, "hidden");
        document.dispatchEvent(new Event("visibilitychange"));
      });
    await expect(page.locator("iframe.pressed")).toHaveCount(0);
    expect(await pan(page)).toBeCloseTo(100, 1);
  });
}

// compact-host.spec.ts R21: one finger on the canvas, then another on paper.
test("019 R8.b a second finger cannot interrupt a stroke, the next one pans", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium" ||
      !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
    "Simultaneous touch contacts require CDP and a touch profile",
  );
  await canvasPage(page);
  await open(page);
  const pad = (await start(page, "paint")).locator("canvas");
  const session = await page.context().newCDPSession(page);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    ...points: number[][]
  ) => {
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
    await tick(page);
  };
  const [x, y] = await center(frame(page, "paint"));
  const [a, b] = await paper(page);
  const before = await camera(page);
  await touch("touchStart", [x, y]);
  await expect(frame(page, "paint")).toHaveClass(/\bpressed\b/);
  await touch("touchStart", [x, y], [a, b]);
  await touch("touchMove", [x, y], [a + 100, b]);
  await touch("touchMove", [x + 40, y], [a + 100, b]);
  await expect(pad).toHaveAttribute("data-log", /^down(\d+) (move\1 )+$/);
  await touch("touchEnd");
  await expect(pad).toHaveAttribute("data-log", /up\d+ $/);
  await expect(frame(page, "paint")).not.toHaveClass(/\bpressed\b/);
  expect(await camera(page)).toEqual(before);
  await touch("touchStart", [a, b]);
  await touch("touchMove", [a + 100, b]);
  await touch("touchEnd");
  expect((await camera(page)).x - before.x).toBeCloseTo(100, 0);
});

// touch.spec.ts R13.a–c. The still is now also the Start control.
test("019 R9.a one tap starts Notes, Done covers it, only a tap returns to the draft", async ({
  page,
  browserName,
}) => {
  test.skip(
    !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
    "Only touch screens have covers",
  );
  await open(page);
  const notes = win(page);
  const startButton = notes.getByRole("button", { name: "Tap to start Notes" });
  await startButton.focus();
  await tick(page);
  await expect(frame(page)).toHaveCount(0);
  const area = notes.locator(".demo-area");
  const b = (await area.boundingBox())!;
  await page.touchscreen.tap(b.x + 20, b.y + 20);
  await expect(notes).toHaveClass(/\bactive\b/);
  await expect(text(page)).toBeFocused();
  await expect(frame(page)).toHaveCSS("pointer-events", "auto");
  expect((await notes.boundingBox())!.width).toBeCloseTo(
    page.viewportSize()!.width,
    0,
  );
  const draft = text(page);
  await draft.fill("kept");
  const events = await draft.evaluateHandle(() => {
    const log: string[] = [];
    for (const type of [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
    ])
      window.addEventListener(type, () => log.push(type), true);
    return log;
  });
  const done = notes.getByRole("button", { name: "Done" });
  await done.tap();
  const cover = notes.getByRole("button", { name: "Tap to use" });
  await expect(cover).toBeVisible();
  await expect(frame(page)).toHaveCSS("pointer-events", "none");
  await expect(frame(page)).toHaveAttribute("inert", "");
  await swipeCover(page, cover, browserName);
  await expect(cover).toBeVisible();
  expect(await events.jsonValue()).toEqual([]);
  await cover.tap();
  await expect(done).toBeVisible();
  await expect(frame(page)).toHaveCSS("pointer-events", "auto");
  await expect(draft).toHaveValue("kept");
  await draft.tap();
  await expect.poll(() => events.jsonValue()).toContain("pointerdown");
  await page.keyboard.press("Escape");
  await expect(cover).toBeFocused();
  await expect(done).toBeHidden();
  await cover.tap();
  const app = frame(page).contentFrame();
  await app.getByRole("button", { name: "File" }).press("ArrowDown");
  await app.getByRole("menuitem", { name: "Close", exact: true }).tap();
  await app.getByRole("button", { name: "Don't save" }).tap();
  await expect(frame(page)).toHaveCount(0);
  await expect(notes).not.toHaveClass(/\bactive\b/);
  await expect(startButton).toBeFocused();
});

// touch.spec.ts R13.b only one window takes touches, now with two late frames.
test("019 R9 only one late frame takes input on touch screens", async ({
  page,
}) => {
  test.skip(
    !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
    "Only touch screens have Done",
  );
  await canvasPage(page);
  await open(page);
  await start(page);
  await start(page, "paint");
  await expect(frame(page)).toHaveCSS("pointer-events", "none");
  await expect(win(page).locator(".cover")).toBeVisible();
  await expect(frame(page, "paint")).toHaveCSS("pointer-events", "auto");
  await expect(page.locator("[data-win].active")).toHaveCount(1);
  await win(page).locator(".cover").focus();
  await tick(page);
  await win(page).locator(".cover").tap();
  await expect(frame(page, "paint")).toHaveCSS("pointer-events", "none");
  await expect(frame(page)).toHaveCSS("pointer-events", "auto");
  await expect(page.locator("[data-win].active")).toHaveCount(1);
});

// expand.spec.ts R14.d,f and notes.spec.ts R1.a. Widths here are in the app's own CSS pixels.
async function fits(page: Page, home: boolean) {
  await expect
    .poll(() =>
      text(page).evaluate((_, home) => {
        const root = document.documentElement;
        const main = document.querySelector("main")!;
        const width = root.clientWidth;
        const rect = main.getBoundingClientRect();
        return (
          (!home || innerWidth === 420) &&
          main.clientWidth === Math.max(width, 420) &&
          Math.abs(rect.width - width) < 1 &&
          root.scrollWidth === width &&
          [...document.querySelectorAll("button,textarea,input")].every(
            (control) => {
              const box = control.getBoundingClientRect();
              return box.left >= -1 && box.right <= width + 1;
            },
          )
        );
      }, home),
    )
    .toBe(true);
  if (!home) {
    const b = (await frame(page).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(b.width).toBeGreaterThan(page.viewportSize()!.width - 30);
  }
}

async function toggle(page: Page, role: "dialog" | "region", id = "notes") {
  const target = win(page, id);
  await target.locator(".expand").click();
  await expect(target).toHaveAttribute("role", role);
  await expect(target).not.toHaveClass(/\bresizing\b/);
}

test("019 R10.a the same Notes document fits through Expand, rotate and Restore with motion", async ({
  page,
}) => {
  const loads: string[] = [];
  page.on("framenavigated", (f) => {
    if (f.url().endsWith("/apps/notes/")) loads.push(f.url());
  });
  await open(page, true);
  await start(page);
  await fits(page, true);
  const editor = text(page);
  await editor.fill("first\nsecond");
  const original = await editor.elementHandle();
  await toggle(page, "dialog");
  await fits(page, false);
  await expect(editor).toHaveValue("first\nsecond");
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
  await expect(win(page)).toHaveCSS("width", height + "px");
  await fits(page, false);
  await toggle(page, "region");
  await fits(page, true);
  expect(
    await original!.evaluate(
      (el) => el.isConnected && el === document.querySelector("textarea"),
    ),
  ).toBe(true);
  await expect(editor).toHaveValue("first\nsecond");
  expect(loads).toHaveLength(1);
});

// quick-tools-notes.spec.ts R10 Find and Save As, readme-expand.spec.ts R4.b.
test("019 R10.a, R11.a Start in Expand, Esc closes Save As and Find before Restore", async ({
  page,
}) => {
  await open(page);
  await win(page).focus();
  await tick(page);
  await toggle(page, "dialog");
  const app = await start(page);
  await fits(page, false);
  await page.keyboard.press("Control+f");
  const find = app.getByPlaceholder("Find", { exact: true });
  await expect(find).toBeFocused();
  await page.keyboard.press("Control+s");
  await expect(app.getByRole("dialog").locator("input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(app.getByRole("dialog")).toHaveCount(0);
  await expect(find).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(find).toBeHidden();
  await expect(text(page)).toBeFocused();
  await expect(win(page)).toHaveAttribute("role", "dialog");
  await page.keyboard.press("Escape");
  await expect(win(page)).toHaveAttribute("role", "region");
  await expect(win(page).locator(".expand")).toBeFocused();
  await expect(frame(page)).toHaveCSS("pointer-events", "auto");
});

async function tab(page: Page, stop: Locator, back = false) {
  await page.keyboard.press(back ? "Shift+Tab" : "Tab");
  await expect(stop).toBeFocused();
}

// quick-tools-notes.spec.ts R10.a, R10 Shift+Tab and a later Tab. host-input.spec.ts R5 Writer menu row.
test("019 R11.a Notes accepts Tab, Esc leaves for either neighbor and Tab can return", async ({
  page,
}) => {
  test.skip(
    await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    "On touch, Esc uses Done",
  );
  await open(page);
  const app = await start(page);
  const region = win(page);
  const expand = region.locator(".expand");
  const file = app.getByRole("button", { name: "File", exact: true });
  await expand.focus();
  await tab(page, file);
  await tab(page, expand, true);
  await tab(page, file);
  for (const name of ["Edit", "View", "Help"])
    await tab(page, app.getByRole("button", { name, exact: true }));
  await tab(page, text(page));
  await page.keyboard.type("abc");
  await page.keyboard.press("Tab");
  await expect(text(page)).toHaveValue("abc  ");
  await page.keyboard.press("Escape");
  await expect(region).toBeFocused();
  await tab(page, page.locator("#zOut"));
  await tab(page, text(page), true);
  await page.keyboard.press("Escape");
  await expect(region).toBeFocused();
  await tab(page, win(page, "music").locator("button:visible").last(), true);
  await tab(page, region);
  await tab(page, region.locator(".home"));
  await expect(text(page)).toHaveValue("abc  ");
});

// host-input.spec.ts R5 Esc then Tab, R5 Esc then Shift+Tab and R18.a keys.
test("019 R11.a native Tab across a canvas in both directions, Esc arms one Tab", async ({
  page,
}) => {
  test.skip(
    await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    "On touch, Esc uses Done",
  );
  await canvasPage(page);
  await open(page);
  const app = await start(page, "paint");
  const region = win(page, "paint");
  const expand = region.locator(".expand");
  const pad = app.locator("canvas");
  const first = app.locator("#options");
  const last = app.locator("#last");
  await expand.focus();
  await tab(page, first);
  await tab(page, pad);
  await tab(page, last);
  await tab(page, win(page, "music"));
  await tab(page, last, true);
  await expect(region).toBeInViewport({ ratio: 0.99 });
  await tab(page, pad, true);
  await tab(page, first, true);
  await tab(page, expand, true);
  await region.focus();
  await page.keyboard.press("Alt+ArrowRight");
  await tick(page);
  await pad.focus();
  const before = await camera(page);
  const box = await region.boundingBox();
  for (const key of ["ArrowDown", "ArrowRight", "Home"])
    await page.keyboard.press(key);
  expect(await camera(page)).toEqual(before);
  expect(await region.boundingBox()).toEqual(box);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowDown");
  await tab(page, last);
  for (const reverse of [false, true]) {
    await pad.focus();
    await page.keyboard.press("Escape");
    await expect(pad).toBeFocused();
    await tab(page, region, reverse);
    if (!reverse) await tab(page, win(page, "music"));
    else {
      await page.keyboard.press("Shift+Tab");
      expect(
        await win(page, "insider").evaluate((el) =>
          el.contains(document.activeElement),
        ),
      ).toBe(true);
    }
  }
});

// host-window.spec.ts R3 New Game and readme-expand.spec.ts R4.a,b.
test("019 R11.a expanded Tab never reaches the sheet, Esc leaves the menu, dialog, then window", async ({
  page,
}) => {
  await canvasPage(page);
  await open(page);
  const app = await start(page, "paint");
  const paint = win(page, "paint");
  await toggle(page, "dialog", "paint");
  const done = paint.locator(".done");
  if (await done.isVisible()) await tab(page, done);
  await tab(page, app.locator("#options"));
  await tab(
    page,
    (await done.isVisible()) ? done : paint.locator(".expand"),
    true,
  );
  await tab(page, app.locator("#options"));
  await tab(page, app.locator("canvas"));
  await tab(page, app.locator("#last"));
  await page.keyboard.press("Tab");
  expect(
    await paint.evaluate(
      (el) =>
        el.contains(document.activeElement) ||
        document.activeElement === document.body,
    ),
  ).toBe(true);
  await expect(
    page.locator(
      "[data-win]:not([role=dialog]):not([inert]),#card:not([inert]),.mapbox:not([inert])",
    ),
  ).toHaveCount(0);
  // Tab can have gone to the browser's own controls. Come back with a click.
  await app.locator("#options").click();
  const level = app.locator("#level");
  await expect(level).toBeFocused();
  await level.press("Enter");
  await expect(app.locator("#easy")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(app.locator("#easy")).toBeHidden();
  await expect(level).toBeFocused();
  await expect(paint).toHaveAttribute("role", "dialog");
  await page.keyboard.press("Escape");
  await expect(app.locator("dialog")).toHaveCount(0);
  await expect(app.locator("#options")).toBeFocused();
  await expect(paint).toHaveAttribute("role", "dialog");
  await page.keyboard.press("Escape");
  await expect(paint).toHaveAttribute("role", "region");
  await expect(paint.locator(".expand")).toBeFocused();
});
