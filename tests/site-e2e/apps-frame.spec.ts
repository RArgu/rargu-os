import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { appEntries } from "../../site/app-entries";
import { expect, test } from "../e2e/helpers";

const win = (page: Page, id = "notes") => page.locator(`[data-win="${id}"]`);
const start = (page: Page) =>
  win(page).getByRole("button", { name: /^(Tap to )?start Notes$/i });
const frame = (page: Page) => win(page).locator("iframe");
const notes = (page: Page) => frame(page).contentFrame();
const editor = (page: Page) => notes(page).locator("textarea");
const bar = (page: Page) => win(page).locator(".bar .t");
const still = (page: Page) => win(page).locator("picture img");
const paint = (page: Page) =>
  page.evaluate(() => new Promise(requestAnimationFrame));
const script = /\/assets\/index-[\w-]+\.js$/;

async function open(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  await page.evaluate(() => document.fonts.ready);
  await paint(page);
}

async function navigate(page: Page, id: string) {
  const toggle = page.locator(".railtoggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.locator(id === "reset" ? "#reset" : `[data-go="${id}"]`).click();
  await paint(page);
}

async function focused(page: Page) {
  await expect(frame(page)).toHaveCount(1);
  await expect(frame(page)).toBeFocused();
  await expect(editor(page)).toBeFocused();
  await expect(still(page)).toBeHidden();
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("019 R3 no Start buttons or app frames", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".demo-area button, iframe")).toHaveCount(0);
  });
});

// quick-tools-notes.spec.ts R9 used to start the app on fit. Now only a press starts it.
test("019 R3.a,c pan over all four stills and visit CastleSiege without any app requests", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await open(page);
  const touch = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches,
  );
  await expect(page.locator("iframe")).toHaveCount(0);
  for (const id of ["castlesiege", "paint", "music", "notes"]) {
    const target = win(page, id);
    await target.evaluate(async (el) => {
      const box = el.getBoundingClientRect();
      document.getElementById("vp")!.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: box.left + box.width / 2 - innerWidth / 2,
          deltaY: box.top + box.height / 2 - innerHeight / 2,
        }),
      );
      await new Promise(requestAnimationFrame);
    });
    await expect(target).toBeInViewport();
    await expect(
      target.getByRole("button", { name: /^(Tap to )?start /i }),
    ).toHaveCount(appEntries.includes(id) ? 1 : 0);
    await expect(page.locator("iframe")).toHaveCount(0);
  }
  await expect(start(page)).toHaveText(touch ? "Tap to start" : "Start");
  // 019 R9.a makes the whole picture Start on a touch screen.
  if (!touch) await still(page).click({ position: { x: 40, y: 40 } });
  await expect(win(page, "castlesiege")).not.toBeInViewport();
  await navigate(page, "castlesiege");
  await expect(win(page, "castlesiege")).toBeFocused();
  await expect(win(page, "castlesiege")).toBeInViewport();
  await expect(page.locator("iframe")).toHaveCount(0);
  const sheet = await page.evaluate(() => [
    "/",
    ...Array.from(document.scripts, (s) => new URL(s.src).pathname),
    ...Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
      (s) => new URL(s.href).pathname,
    ),
    ...[
      ...document.querySelectorAll<HTMLTemplateElement>("template[data-js]"),
    ].flatMap((t) => [t.dataset.js, t.dataset.css]),
  ]);
  expect(
    requests.filter(
      (path) =>
        !sheet.includes(path) &&
        !/^\/(stills\/.*\.jpg|castlewars\/.*\.png|media\/instacad-poster\.webp|assets\/.*\.(ttf|woff2))$/.test(
          path,
        ),
    ),
  ).toEqual([]);
});

// Install after the sheet loads. Only Notes requests another index script.
async function holdScript(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const requested = page.waitForRequest(script);
  await page.route(
    script,
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  return { requested, release };
}

test("019 R3.b two presses during a held script leave one frame, one editor and the same box", async ({
  page,
}) => {
  await open(page);
  await start(page).focus();
  await paint(page);
  const before = await win(page).boundingBox();
  const { requested, release } = await holdScript(page);
  const requests: string[] = [];
  page.on("request", (r) => {
    if (script.test(r.url()) || r.isNavigationRequest()) requests.push(r.url());
  });
  await start(page).dblclick();
  await requested;
  await expect(frame(page)).toHaveCount(1);
  await expect(frame(page)).toHaveAttribute("title", "Notes");
  await expect(frame(page)).toHaveAttribute("src", "/apps/notes/");
  await expect(still(page)).toBeVisible();
  await expect(win(page).getByRole("status")).toHaveText("Loading…");
  expect(await win(page).boundingBox()).toEqual(before);
  const original = await frame(page).elementHandle();
  release();
  await focused(page);
  expect(requests).toHaveLength(2);
  expect(await original!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await win(page).boundingBox()).toEqual(before);
  await page.keyboard.type("once");
  await expect(editor(page)).toHaveValue("once");
});

for (const key of ["Enter", "Space"]) {
  test(`019 R3.b ${key} starts Notes from the keyboard`, async ({ page }) => {
    await open(page);
    await start(page).focus();
    await expect(start(page)).toBeInViewport();
    await page.keyboard.press(key);
    await focused(page);
  });
}

for (const change of ["focus", "navigate", "reset", "pan", "drag", "hold"]) {
  test(`019 R3.b,c ${change} during startup cancels the pending focus`, async ({
    page,
  }) => {
    await open(page);
    const { requested, release } = await holdScript(page);
    await navigate(page, "notes");
    await requested;
    if (change === "focus") await win(page, "music").focus();
    if (change === "navigate") await navigate(page, "castlesiege");
    // Neither a programmatic Reset nor the wheel has to move the focus.
    if (change === "reset")
      await page.evaluate(() => document.getElementById("reset")!.click());
    if (change === "pan") await pan(page, 3000);
    // Codex review 019, finding 6: a window drag moves no focus and no camera.
    if (change === "drag" || change === "hold") {
      const box = (await win(page).locator(".bar").boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      if (change === "drag") {
        await page.mouse.move(x + 30, y + 20, { steps: 3 });
        await page.mouse.up();
      }
    }
    const active = await page.evaluateHandle(() => document.activeElement!);
    release();
    await expect(notes(page).locator("html")).toHaveAttribute(
      "data-seen",
      /true|false/,
    );
    await expect(frame(page)).toBeVisible();
    expect(await active.evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
    await expect(frame(page)).not.toBeFocused();
  });
}

// quick-tools-notes.spec.ts R9 Notes started by its card icon takes the caret.
test("019 R3.c, R7 Quick tools starts and refocuses Notes, Reset keeps the same work", async ({
  page,
}) => {
  await open(page);
  await navigate(page, "notes");
  await focused(page);
  await expect(win(page)).toBeInViewport({ ratio: 0.99 });
  const first = await frame(page).elementHandle();
  await page.keyboard.type("kept");
  await editor(page).press("Control+f");
  await expect(
    notes(page).getByPlaceholder("Find", { exact: true }),
  ).toBeFocused();
  await navigate(page, "reset");
  await expect(editor(page)).toHaveValue("kept");
  await navigate(page, "castlesiege");
  await expect(win(page, "castlesiege")).toBeFocused();
  await navigate(page, "notes");
  await focused(page);
  expect(await first!.evaluate((el) => el.isConnected)).toBe(true);
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await expect(editor(page)).toHaveValue("kept!");
});

// host-load.spec.ts R12: every fault gets a new attempt after the fault clears.
for (const fault of ["page", "script", "style", "main", "timeout"]) {
  test(`019 R4.a failed ${fault} leaves the still and Try again starts a fresh page`, async ({
    page,
    errors,
  }) => {
    if (fault === "main") {
      await page.addInitScript(() => {
        // Throw from Writer's first applyView(), inside main(). Firefox runs this
        // while the iframe is still about:blank, so check the place on use.
        Object.defineProperty(HTMLTextAreaElement.prototype, "wrap", {
          configurable: true,
          set() {
            if (location.pathname === "/apps/notes/" && !location.search)
              throw new Error("broken main");
          },
        });
      });
    }
    if (fault === "timeout") {
      const time = Date.UTC(2026, 11, 15);
      await page.clock.install({ time });
      await page.clock.pauseAt(time + 1000);
      await page.goto("/");
      await page.clock.runFor(16);
    } else await open(page);
    const pages: string[] = [];
    page.on("request", (r) => {
      if (r.isNavigationRequest()) pages.push(r.url());
    });
    const url =
      fault === "page"
        ? "/apps/notes/"
        : fault === "script"
          ? script
          : /\/assets\/index-[\w-]+\.css$/;
    if (fault !== "main" && fault !== "timeout")
      await page.route(
        url,
        (route) =>
          route.fulfill({
            status: fault === "page" ? 404 : 503,
            contentType:
              fault === "page"
                ? "text/html"
                : fault === "script"
                  ? "text/javascript"
                  : "text/css",
            body: fault === "page" ? "<p>Missing page</p>" : "",
          }),
        { times: 1 },
      );
    const held = fault === "timeout" ? await holdScript(page) : undefined;
    await start(page).press("Enter");
    if (held) {
      await held.requested;
      await page.clock.fastForward(14_999);
      await expect(win(page).getByRole("status")).toHaveText("Loading…");
      await page.clock.fastForward(1);
    }
    const retry = win(page).getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await expect(win(page).getByRole("status")).toHaveText(
      "Couldn’t load Notes.",
    );
    await expect(still(page)).toBeVisible();
    await expect(bar(page)).toHaveText("notes.txt");
    await expect(frame(page)).toHaveCount(0);
    held?.release();
    if (held) await page.clock.resume();
    await retry.click();
    await focused(page);
    await expect(retry).toHaveCount(0);
    expect(pages).toHaveLength(2);
    expect(pages[1]).toMatch(/\/apps\/notes\/\?retry=1$/);
    if (["page", "script", "style"].includes(fault)) {
      // The helper treats the intentional HTTP failure as a console error.
      errors.splice(
        0,
        errors.length,
        ...errors.filter((e) => !/^console: .*status of (404|503)/.test(e)),
      );
    }
  });
}

test("019 R5.a both partners ignore a wrong origin, wrong sender and unknown type", async ({
  page,
}) => {
  await open(page);
  await navigate(page, "notes");
  await focused(page);
  const html = notes(page).locator("html");
  await expect(html).toHaveAttribute("data-seen", "true");
  await expect(bar(page)).toHaveText("Notes - untitled");
  for (const fault of ["origin", "sender", "type"]) {
    await frame(page).evaluate((el: HTMLIFrameElement, fault) => {
      const source = fault === "sender" ? window : el.contentWindow;
      const origin =
        fault === "origin" ? "https://wrong.invalid" : location.origin;
      const data = {
        type: fault === "type" ? "other" : "title",
        title: "wrong title",
      };
      dispatchEvent(new MessageEvent("message", { source, origin, data }));
    }, fault);
    await html.evaluate((_, fault) => {
      const source = fault === "sender" ? window : parent;
      const origin =
        fault === "origin" ? "https://wrong.invalid" : location.origin;
      const data = { type: fault === "type" ? "other" : "seen", seen: false };
      dispatchEvent(new MessageEvent("message", { source, origin, data }));
    }, fault);
    await expect(bar(page)).toHaveText("Notes - untitled");
    await expect(html).toHaveAttribute("data-seen", "true");
  }
});

async function pan(page: Page, deltaX: number) {
  await page.locator("#vp").evaluate(async (el, deltaX) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaX }));
    await new Promise(requestAnimationFrame);
  }, deltaX);
}

// As in demos-frame.spec.ts, route a small counter through the real entry.
test("019 R4, R5 failed restores the title, late messages are ignored and seen follows the demos", async ({
  page,
}) => {
  await page.route(/\/apps\/notes\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<html data-state="starting"><body data-log=""><script>
      addEventListener("message", ({ data }) => {
        if (data.type === "seen") document.body.dataset.log += Number(data.seen);
      });
      parent.postMessage({ type: "title", title: "Test app" }, location.origin);
      if (location.search) parent.postMessage({ type: "ready" }, location.origin);
    </script></body></html>`,
    }),
  );
  await open(page);
  await navigate(page, "notes");
  await expect(bar(page)).toHaveText("Test app");
  const late = await frame(page).evaluateHandle(
    (el: HTMLIFrameElement) =>
      new MessageEvent("message", {
        source: el.contentWindow,
        origin: location.origin,
        data: { type: "closed" },
      }),
  );
  const body = notes(page).locator("body");
  await expect(body).toHaveAttribute("data-log", "");
  await body.evaluate(() =>
    parent.postMessage({ type: "failed" }, location.origin),
  );
  await expect(bar(page)).toHaveText("notes.txt");
  await win(page).getByRole("button", { name: "Try again" }).click();
  await expect(body).toHaveAttribute("data-log", "1");
  await late.evaluate((event) => dispatchEvent(event));
  await pan(page, 3000);
  await expect(body).toHaveAttribute("data-log", "10");
  await pan(page, -3000);
  await expect(body).toHaveAttribute("data-log", "101");
  for (const hidden of [true, false]) {
    await page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: hidden,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  }
  await expect(body).toHaveAttribute("data-log", "10101");
  await page.locator("#zFit").click();
  await paint(page);
  const other = win(page, "castlewars").locator(".expand");
  await other.click();
  await expect(body).toHaveAttribute("data-log", "101010");
  await other.click();
  await expect(body).toHaveAttribute("data-log", "1010101");
});

// Use File by keyboard so the same actions work at every sheet zoom.
async function close(page: Page) {
  await notes(page).getByRole("button", { name: "File" }).press("ArrowDown");
  const menu = notes(page).getByRole("menu");
  await menu.press("ArrowDown");
  await menu.press("ArrowUp");
  await expect(menu.locator(".active")).toHaveText("Close");
  await menu.press("Enter");
}

const answer = (page: Page, name: string) =>
  notes(page)
    .getByRole("dialog")
    .getByRole("button", { name, exact: true })
    .press("Enter");

async function closed(page: Page) {
  await expect(frame(page)).toHaveCount(0);
  await expect(bar(page)).toHaveText("notes.txt");
  await expect(still(page)).toBeVisible();
  await expect(start(page)).toBeFocused();
}

// notes.spec.ts R2.b clean Close and dirty Close. quick-tools-notes.spec.ts R9 title and caret.
test("019 R5.b, R7.a Close, Cancel, canceled file name and Don't save", async ({
  page,
}) => {
  await open(page);
  await navigate(page, "notes");
  await focused(page);
  await close(page);
  await closed(page);
  await start(page).press("Space");
  await focused(page);
  await editor(page).fill("draft");
  await expect(bar(page)).toHaveText("Notes - untitled *");
  await expect(bar(page)).toHaveAccessibleName("Notes");
  const dialog = notes(page).getByRole("dialog");
  for (const name of ["Cancel", "Save"]) {
    await close(page);
    await expect(dialog).toContainText("Save your changes before closing?");
    await answer(page, name);
    if (name === "Save") {
      await expect(dialog.locator("input")).toHaveValue("untitled.txt");
      await answer(page, "Cancel");
    }
    await expect(dialog).toHaveCount(0);
    await expect(editor(page)).toHaveValue("draft");
    await expect(bar(page)).toHaveText("Notes - untitled *");
  }
  await close(page);
  await answer(page, "Don't save");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
  await start(page).click();
  await focused(page);
  await expect(editor(page)).toHaveValue("");
});

// host-files.spec.ts R6.c cancels the automatic click. Only the sheet link can download.
test("019 R7.a Save on Close keeps the bytes until the next start", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // On window: Firefox runs this before the iframe has its real document.
    window.addEventListener("click", (e) => {
      if (
        !e.isTrusted &&
        e.target instanceof HTMLAnchorElement &&
        e.target.download
      )
        e.preventDefault();
    });
  });
  const got: string[] = [];
  page.on("download", (d) => got.push(d.suggestedFilename()));
  await open(page);
  await navigate(page, "notes");
  await focused(page);
  const contents = "first line\nMéxico ✨";
  await editor(page).fill(contents);
  await close(page);
  await answer(page, "Save");
  const input = notes(page).getByRole("dialog").locator("input");
  await input.fill("kept.txt");
  await answer(page, "OK");
  await closed(page);
  const link = win(page).getByRole("link", { name: "Download kept.txt" });
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.y).toBeGreaterThan(
    (await start(page).boundingBox())!.y,
  );
  expect(got).toEqual([]);
  const pending = page.waitForEvent("download");
  await link.press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toBe("kept.txt");
  expect(await readFile(await download.path())).toEqual(Buffer.from(contents));
  const url = await link.getAttribute("href");
  const revoked = await page.evaluateHandle(() => {
    const urls: string[] = [];
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      urls.push(url);
      revoke(url);
    };
    return urls;
  });
  await start(page).click();
  await focused(page);
  await expect(link).toHaveCount(0);
  expect(await revoked.jsonValue()).toContain(url);
  await expect(editor(page)).toHaveValue("");

  // A prior Save must not leave a stale file when the visitor discards a later edit.
  await editor(page).fill("previous");
  await editor(page).press("Control+s");
  await input.fill("previous.txt");
  await answer(page, "OK");
  await expect(bar(page)).toHaveText("Notes - previous.txt");
  await editor(page).fill("discard");
  await close(page);
  await answer(page, "Don't save");
  await closed(page);
  await expect(win(page).getByRole("link")).toHaveCount(0);
});
