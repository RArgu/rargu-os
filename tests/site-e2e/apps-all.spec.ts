import type { FrameLocator, Locator, Page } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import {
  apps,
  camera,
  edit,
  keyMenu,
  ready,
  sheet,
  startApp,
  startButton,
  swipeCover,
  win,
  type AppId,
} from "./app-steps";
import { audio, audioProbe, hasAudio } from "./audio";

const width = { castlesiege: 616, paint: 430, music: 552, notes: 420 };
const last = {
  castlesiege: ".cs-actions button:last-child",
  paint: ".paint-swatch:last-child",
  music: '[aria-label="Pitch sweep"]',
  notes: "textarea",
};

// quick-tools.spec.ts R2.a, castlesiege-sheet.spec.ts R2.a. Allow scrolling inside the editor lists only.
async function fits(app: Page | FrameLocator, id: AppId, direct = false) {
  await expect
    .poll(() =>
      app.locator("main").evaluate(
        (main, { home, direct }) => {
          const root = document.documentElement;
          const w = root.clientWidth;
          const r = main.getBoundingClientRect();
          const errors: string[] = [];
          if (
            root.scrollWidth > w ||
            Math.abs(r.width - w) > 1 ||
            main.clientWidth !== Math.max(home, w)
          )
            errors.push(
              "width " + [root.scrollWidth, w, r.width, main.clientWidth],
            );
          if (direct && Math.abs(r.height - innerHeight) > 1)
            errors.push("height " + r.height);
          for (const el of main.querySelectorAll(
            "button,input,textarea,canvas,[tabindex],.trk-cell,.trk-orderlist,.trk-side,.cs-ref-item,.cs-moves,.cs-moves li,.statusbar",
          )) {
            if (el.closest(".hidden,[hidden]")) continue;
            const b = el.getBoundingClientRect();
            const list = el.parentElement?.closest(
              ".trk-orderlist,.trk-side,.trk-grid,.cs-moves",
            );
            const scrolls = (axis: "overflowX" | "overflowY") =>
              list && /auto|scroll/.test(getComputedStyle(list)[axis]);
            if (
              !b.width ||
              !b.height ||
              getComputedStyle(el).visibility === "hidden" ||
              ((b.left < -1 || b.right > w + 1) && !scrolls("overflowX")) ||
              (direct &&
                (b.top < -1 || b.bottom > innerHeight + 1) &&
                !scrolls("overflowY"))
            )
              errors.push(el.outerHTML.slice(0, 100));
          }
          return errors;
        },
        { home: width[id], direct },
      ),
    )
    .toEqual([]);
}

async function expanded(page: Page, id: AppId) {
  const region = win(page, id);
  await expect(region).toHaveAttribute("role", "dialog");
  await expect(region).not.toHaveClass(/\bresizing\b/);
  const w = page.viewportSize()!.width;
  await expect(region).toHaveCSS("width", w + "px");
  const frame = region.locator("iframe");
  const b = (await frame.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(w);
  expect(b.width).toBeGreaterThan(w - 30);
  await fits(frame.contentFrame(), id);
}

async function appearance(
  app: FrameLocator,
  id: AppId,
  dark: boolean,
  reduced: boolean,
) {
  await expect(app.locator("html")).toHaveAttribute(
    "data-motion",
    reduced ? "reduced" : "full",
  );
  if (id === "notes") {
    // 015 R7 keeps the yellow paper. Only the focus color follows the scheme.
    await expect(app.locator("textarea")).toHaveCSS(
      "background-color",
      "rgb(255, 243, 168)",
    );
    await expect
      .poll(() =>
        app
          .locator("textarea")
          .evaluate((el) =>
            getComputedStyle(el).getPropertyValue("--focus").trim(),
          ),
      )
      .toBe(dark ? "#7f6b3a" : "#1d2b53");
    return;
  }
  await expect(app.locator(".app")).toHaveCSS(
    "background-color",
    dark ? "rgb(29, 43, 83)" : "rgb(194, 195, 199)",
  );
  if (id === "music") {
    await expect(app.getByRole("grid")).toHaveCSS(
      "color",
      dark ? "rgb(0, 228, 54)" : "rgb(255, 241, 232)",
    );
    await expect(app.locator('[data-icon="play-16"]')).toHaveCSS(
      "background-image",
      /play-16-/,
    );
  } else {
    const glyph = app.locator(
      id === "paint" ? '[data-icon="tool-line"]' : '[data-icon="undo-16"]',
    );
    await expect(glyph).toHaveCSS("mask-image", /url\(/);
    await expect(glyph).toHaveCSS(
      "background-color",
      dark ? "rgb(255, 241, 232)" : "rgb(0, 0, 0)",
    );
    if (id === "castlesiege")
      await expect(app.locator(".cs-piece").first()).toHaveCSS(
        "transition-duration",
        reduced ? "0s" : "0.12s",
      );
  }
}

for (const id of apps) {
  // quick-tools.spec.ts R2.a, quick-tools-notes.spec.ts R9, castlesiege-sheet.spec.ts R1.a.
  test(
    "019 R1.a " + id + " fills the direct page and accepts input",
    async ({ page }) => {
      await page.goto("/apps/" + id + "/");
      await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("[data-app-focus]")).toBeVisible();
      if (id === "music") await expect(page).toHaveTitle("Music - demo.trk");
      await fits(page, id, true);
      await page.locator(".menubar-item").first().click();
      await expect(page.getByRole("menu")).toBeVisible();
    },
  );

  // touch.spec.ts R13.a–c, apps-input.spec.ts R9.a, now with the real pages.
  test(
    "019 R9.a " +
      id +
      " starts on the picture, Done protects the app during a 100 px swipe",
    async ({ page, browserName }) => {
      test.skip(
        !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)),
        "Only coarse pointers get Tap to start, Done and the cover",
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      await sheet(page);
      const region = win(page, id);
      await startButton(region);
      const area = region.locator(".demo-area");
      const b = (await area.boundingBox())!;
      await expect(region.locator("iframe")).toHaveCount(0);
      await page.touchscreen.tap(b.x + 20, b.y + 20);
      const app = await ready(region);
      await expect(region).toHaveClass(/\bactive\b/);
      const kept = await edit(app, id);
      await kept();
      const done = region.getByRole("button", { name: "Done" });
      await done.tap();
      const cover = region.getByRole("button", { name: "Tap to use" });
      await expect(cover).toBeVisible();
      await expect(app.owner()).toHaveAttribute("inert", "");
      const events = await app.locator("html").evaluateHandle(() => {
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
      await swipeCover(page, cover, browserName);
      await expect(cover).toBeVisible();
      expect(await events.jsonValue()).toEqual([]);
      await cover.tap();
      await expect(done).toBeVisible();
      await expect(region).toBeInViewport({ ratio: 0.99 });
      await expect(app.owner()).toHaveCSS("pointer-events", "auto");
      await kept();
      // A real tap must reach the same document once the cover is gone.
      const box = (await app.owner().boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await expect.poll(() => events.jsonValue()).toContain("pointerdown");
    },
  );

  // expand.spec.ts R14.d,f. host-styles.spec.ts R14.a/R16 and castlesiege-sheet.spec.ts R9.a.
  test(
    "019 R10.a R14.a " +
      id +
      " keeps work and one frame through live settings, Expand, rotation and Restore",
    async ({ page }) => {
      const loads: string[] = [];
      page.on("framenavigated", (f) => {
        if (f.url().includes("/apps/" + id + "/")) loads.push(f.url());
      });
      await page.emulateMedia({
        colorScheme: "light",
        reducedMotion: "no-preference",
      });
      await sheet(page);
      const region = win(page, id);
      const app = await startApp(region);
      const kept = await edit(app, id);
      await kept();
      await appearance(app, id, false, false);
      await page.emulateMedia({ colorScheme: "dark" });
      await appearance(app, id, true, false);
      await kept();
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await appearance(app, id, true, true);
      await kept();
      await page.emulateMedia({
        colorScheme: "light",
        reducedMotion: "no-preference",
      });
      await appearance(app, id, false, false);
      const toggle = region.locator(".expand");
      await toggle.click();
      await expanded(page, id);
      await kept();
      const { width, height } = page.viewportSize()!;
      await page.setViewportSize({ width: height, height: width });
      await expanded(page, id);
      await kept();
      await toggle.click();
      await expect(region).toHaveAttribute("role", "region");
      await expect(region).not.toHaveClass(/\bresizing\b/);
      await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
      await kept();
      expect(loads).toHaveLength(1);
    },
  );

  // readme-expand.spec.ts R4.b and castlesiege-sheet.spec.ts R6.a New Game.
  test(
    "019 R10.a R11.a " +
      id +
      " starts expanded and Esc restores only after the app is done",
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await sheet(page);
      const region = win(page, id);
      const toggle = region.locator(".expand");
      await toggle.focus();
      await toggle.press("Enter");
      await expect(region).toHaveAttribute("role", "dialog");
      const app = await startApp(region);
      await expanded(page, id);
      if (id === "castlesiege") {
        await page.keyboard.press("F2");
        const panel = app.getByRole("dialog", { name: "New Game" });
        const level = panel.getByRole("button", { name: "Bot level" });
        await level.press("Enter");
        await expect(panel.getByRole("menu")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(panel.getByRole("menu")).toHaveCount(0);
        await expect(level).toBeFocused();
        await expect(region).toHaveAttribute("role", "dialog");
        await page.keyboard.press("Escape");
        await expect(panel).toHaveCount(0);
        await expect(region).toHaveAttribute("role", "dialog");
      }
      await page.keyboard.press("Escape");
      await expect(region).toHaveAttribute("role", "region");
      await expect(toggle).toBeFocused();
      await expect(app.owner()).toBeVisible();
    },
  );
}

// host-input.spec.ts R5 Esc then Tab in both directions, R18.a keys. quick-tools-notes.spec.ts R10.a.
const previous = {
  castlesiege: "#card",
  paint: '[data-win="insider"]',
  music: '[data-win="paint"]',
  notes: '[data-win="music"]',
};
const next = {
  castlesiege: '[data-win="castlewars"]',
  paint: '[data-win="music"]',
  music: '[data-win="notes"]',
  notes: "#zOut",
};

async function tab(page: Page, target: Locator, reverse = false) {
  await page.keyboard.press(reverse ? "Shift+Tab" : "Tab");
  await expect(target).toBeFocused();
}

for (const id of apps) {
  test(
    "019 R11.a " + id + " keeps its keys and admits Tab from either side",
    async ({ page, browserName }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await sheet(page);
      const region = win(page, id);
      const app = await startApp(region);
      const touch = await page.evaluate(
        () => matchMedia("(pointer: coarse)").matches,
      );
      const before = region.locator(
        id === "castlesiege" && browserName !== "webkit"
          ? ".meta a"
          : touch
            ? ".done"
            : ".expand",
      );
      const first = app.locator(".menubar-item").first();
      const end = app.locator(last[id]);
      const after = page.locator(next[id]);
      await before.focus();
      await tab(page, first);
      await tab(page, before, true);
      await tab(page, first);
      // Follow real focus, including browser-specific stops on scrollable lists.
      for (
        let i = 0;
        i < 70 && !(await end.evaluate((el) => el === document.activeElement));
        i++
      ) {
        await page.keyboard.press("Tab");
        await expect(app.owner()).toBeFocused();
      }
      await expect(end).toBeFocused();
      if (id === "notes") {
        await page.keyboard.press("Tab");
        await expect(end).toHaveValue("  ");
        if (!touch) {
          await page.keyboard.press("Escape");
          await expect(region).toBeFocused();
        }
      }
      if (!touch || id !== "notes") {
        await tab(page, after);
        await tab(page, end, true);
      }
      // Home would reset an offset window if the sheet saw the key.
      await region.focus();
      await page.keyboard.press("Alt+ArrowRight");
      await expect
        .poll(() => region.evaluate((el) => el.style.translate))
        .not.toBe("");
      const target = app.locator("[data-app-focus]");
      await target.focus();
      const start = await camera(page);
      const box = await region.boundingBox();
      for (const key of ["ArrowRight", "ArrowDown", "Home"])
        await page.keyboard.press(key);
      expect(await camera(page)).toEqual(start);
      expect(await region.boundingBox()).toEqual(box);
      if (touch) {
        await page.keyboard.press("Escape");
        await expect(region.locator(".cover")).toBeFocused();
        return;
      }
      for (const reverse of [true, false]) {
        await target.focus();
        await page.keyboard.press("Escape");
        if (id !== "notes") {
          await expect(target).toBeFocused();
          await tab(page, region, reverse);
        } else await expect(region).toBeFocused();
        if (reverse) {
          await page.keyboard.press("Shift+Tab");
          await expect(page.locator(previous[id] + " :focus")).toHaveCount(1);
          await tab(page, region);
        } else await tab(page, after);
      }
    },
  );
}

async function sound(app: FrameLocator, id: AppId, on: boolean) {
  if (id === "castlesiege") await keyMenu(app, "Options", "Music");
  else if (id === "music")
    await app
      .getByRole("button", { name: on ? "Play Pattern" : "Stop", exact: true })
      .press("Enter");
  else return;
  await expect.poll(async () => (await audio(app)).intervals).toBe(on ? 1 : 0);
  if (on)
    await expect.poll(async () => (await audio(app)).peak).toBeGreaterThan(0);
}

async function playing(app: FrameLocator) {
  await expect
    .poll(() => audio(app))
    .toMatchObject({ contexts: 1, state: "running", intervals: 1 });
  const before = await audio(app);
  await expect
    .poll(async () => (await audio(app)).time)
    .toBeGreaterThan(before.time);
  return before;
}

// quick-tools-music.spec.ts R6.a, castlesiege-sheet.spec.ts R7.a, quick-tools.spec.ts R12.a.
for (const id of apps) {
  test(
    "019 R6.a sound and Close in " + id + " leave the other running app intact",
    async ({ page }) => {
      const soundAvailable = await hasAudio(page);
      if (soundAvailable) await audioProbe(page);
      else
        test.info().annotations.push({
          type: "Web Audio",
          description:
            "This build lacks Web Audio. Check both editors and Close only.",
        });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await sheet(page);
      const other = id === "music" ? "castlesiege" : "music";
      const peer = await startApp(win(page, other));
      const retained = await edit(peer, other);
      await retained();
      if (soundAvailable) await sound(peer, other, true);
      const region = win(page, id);
      const app = await startApp(region);
      const kept = await edit(app, id);
      await kept();
      const fit = async () => {
        await page.locator("#zFit").click();
        await expect(peer.locator("html")).toHaveAttribute("data-seen", "true");
        await expect(app.locator("html")).toHaveAttribute("data-seen", "true");
      };
      if (soundAvailable) await sound(app, id, true);
      await fit();
      await expect(page.locator("iframe")).toHaveCount(2);
      await retained();
      let beforeClose = 0;
      if (soundAvailable) {
        const otherClock = await playing(peer);
        if (id === "music" || id === "castlesiege") {
          await playing(app);
          // At Fit, CastleSiege is leftmost and Music rightmost. Pan just one out.
          const { at, time } = await region.evaluate((el) => {
            const b = el.getBoundingClientRect();
            const deltaX =
              el.getAttribute("data-win") === "music"
                ? b.left - innerWidth - 1
                : b.right + 1;
            const time = el
              .querySelector("iframe")!
              .contentWindow!.readMusic().time;
            const at = Date.now();
            document
              .getElementById("vp")!
              .dispatchEvent(new WheelEvent("wheel", { deltaX }));
            return { at, time };
          });
          await expect(region).not.toBeInViewport();
          await expect
            .poll(async () => (await audio(app)).suspendedAt)
            .toBeGreaterThanOrEqual(at);
          const paused = await audio(app);
          expect(paused.suspendedAt - at).toBeLessThanOrEqual(250);
          expect(paused.time - time).toBeLessThanOrEqual(0.25);
          expect(paused.state).toBe("suspended");
          await playing(peer);
          expect((await audio(app)).time).toBe(paused.time);
          await fit();
          await playing(app);
          await sound(app, id, false);
          await playing(peer);
          await sound(app, id, true);
        } else expect((await audio(app)).contexts).toBe(0);
        const stillPlaying = await playing(peer);
        expect(stillPlaying.suspendedAt).toBe(otherClock.suspendedAt);
        expect(stillPlaying.time).toBeGreaterThan(otherClock.time);
        beforeClose = stillPlaying.time;
      }
      await kept();
      await keyMenu(app, id === "castlesiege" ? "Game" : "File", "Close");
      await app
        .locator(".dialog-buttons")
        .getByRole("button", {
          name: id === "castlesiege" ? "Close" : "Don't save",
          exact: true,
        })
        .press("Enter");
      await expect(region.locator("iframe")).toHaveCount(0);
      await expect(region.locator(".app-state button")).toBeFocused();
      // Returning focus to Start can move the peer outside the view.
      await page.locator("#zFit").click();
      await expect(peer.locator("html")).toHaveAttribute("data-seen", "true");
      await retained();
      if (soundAvailable) {
        const afterClose = await playing(peer);
        expect(afterClose.time).toBeGreaterThanOrEqual(beforeClose);
      }
    },
  );
}
