import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadProjects } from "../../site/build-page.ts";
import { expectLinks } from "../e2e/card-links";
import { expectNoContactOnPage } from "../e2e/contact";
import { expect, test } from "../e2e/helpers";

const root = resolve(import.meta.dirname, "..", "..");
const dist = join(root, "dist-site");
const projects = loadProjects();
const windows = [
  ...projects,
  { id: "paint", title: "Paint" },
  { id: "music", title: "Music" },
  { id: "notes", title: "Notes" },
];

test("017 R1.c, 018 R8, 019 R1 only the page, the app pages, their assets, stills, unit sheets and InstaCAD media ship", () => {
  expect(readdirSync(dist).sort()).toEqual([
    "apps",
    "assets",
    "castlewars",
    "index.html",
    "media",
    "stills",
  ]);
  expect(readdirSync(join(dist, "media")).sort()).toEqual([
    "instacad-demo.mp4",
    "instacad-demo.webm",
    "instacad-poster.webp",
  ]);
  expect(readdirSync(join(dist, "castlewars")).sort()).toEqual([
    "archer.png",
    "hammerman.png",
    "knight.png",
    "spearman.png",
    "swordsman.png",
    "wizard.png",
  ]);
  expect(readdirSync(join(dist, "stills")).sort()).toEqual(
    windows.flatMap(({ id }) => [`${id}.jpg`, `${id}-dark.jpg`]).sort(),
  );
  const assets = readdirSync(join(dist, "assets"), { withFileTypes: true });
  const icons = readdirSync("site/apps/ui/icons");
  for (const file of assets) {
    expect(file.isFile(), file.name).toBe(true);
    if (file.name.endsWith(".png"))
      expect(icons).toContain(file.name.replace(/-[\w-]{8}\.png$/, ".png"));
    else if (file.name.endsWith(".trk"))
      expect(file.name).toMatch(
        /^(demo|castlesiege-(theme|victory))-[\w-]{8}\.trk$/,
      );
    else expect(file.name).toMatch(/-[\w-]+\.(js|css|woff2|ttf)$/);
  }
  for (const ext of [".js", ".css", ".woff2", ".ttf"]) {
    expect(
      assets.some((file) => file.name.endsWith(ext)),
      ext,
    ).toBe(true);
  }
});

test("R11 the preview returns 404 for /resume and serves the sheet at /", async ({
  page,
}) => {
  // R11: ask as a navigation does. Firefox never finishes loading the empty 404 page.
  const resume = await page.request.get("/resume", {
    headers: { Accept: "text/html" },
  });
  expect(resume.status()).toBe(404);
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("R3.a all content scrolls into view in one column", async ({ page }) => {
    await page.goto("/");
    // Firefox never settles an awaited page promise with JavaScript off: poll.
    await expect
      .poll(() => page.evaluate(() => document.fonts.status))
      .toBe("loaded");
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll("body *")]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.left < 0 || box.right > width;
        })
        .map((el) => el.tagName);
    });
    expect(overflow).toEqual([]);
    let bottom = 0;
    for (const item of windows) {
      const win = page.locator(`[data-win="${item.id}"]`);
      await expect(
        win.getByRole("heading", { name: item.title, exact: true }),
      ).toHaveCount(1);
      if ("summary" in item) {
        await expect(win.locator(".blurb")).toHaveText(item.summary);
        await expect(win.locator(".chip")).toHaveText(item.stack);
        expect(
          await win
            .locator("a")
            .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
        ).toEqual(item.links);
      }
      await expect(win.locator("img")).toHaveCount(1);
      // R3.a: chips and links can share a row or wrap together.
      const rows = await win.evaluate((el) =>
        ["h2", ".blurb", ".meta", "img"].flatMap((selector) => {
          const box = el.querySelector(selector)?.getBoundingClientRect();
          return box
            ? [{ top: box.top + scrollY, bottom: box.bottom + scrollY }]
            : [];
        }),
      );
      for (const row of rows) {
        expect(row.top, item.id).toBeGreaterThanOrEqual(bottom);
        bottom = row.bottom;
      }
      for (const part of await win.locator("h2, .blurb, .chip, a, img").all()) {
        await part.scrollIntoViewIfNeeded();
        await expect(part).toBeVisible();
        await expect(part).toBeInViewport({ ratio: 0.99 });
      }
    }
  });

  test("R16.b each lazy still has alt text and its natural size", async ({
    page,
  }) => {
    await page.goto("/");
    for (const { id } of windows) {
      const img = page.locator(`[data-win="${id}"] img`);
      await expect(img).toHaveAttribute("src", `/stills/${id}.jpg`);
      await expect(img).toHaveAttribute("loading", "lazy");
      await expect(img).toHaveAttribute("alt", /\S/);
      await expect(
        page.locator(`[data-win="${id}"] picture source`),
      ).toHaveAttribute("srcset", `/stills/${id}-dark.jpg`);
      for (const file of [`${id}.jpg`, `${id}-dark.jpg`])
        expect(
          statSync(join(dist, "stills", file)).size,
          file,
        ).toBeLessThanOrEqual(60 * 1024);
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete))
        .toBe(true);
      const [width, height] = await img.evaluate((el: HTMLImageElement) => [
        el.naturalWidth,
        el.naturalHeight,
      ]);
      await expect(img).toHaveAttribute("width", String(width));
      await expect(img).toHaveAttribute("height", String(height));
    }
  });
});

test("R3.b and R17.b the nine regions have headings in project order", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
  const regions = page.locator('section[role="region"]');
  expect(
    await regions.evaluateAll((nodes) =>
      nodes.map((el) => el.getAttribute("data-win")),
    ),
  ).toEqual([
    "castlesiege",
    "castlewars",
    "pentimento",
    "instacad",
    "crawler",
    "insider",
    "paint",
    "music",
    "notes",
  ]);
  for (const { id, title } of windows) {
    const region = page.getByRole("region", { name: title, exact: true });
    await expect(region).toHaveAttribute("data-win", id);
    const heading = region.getByRole("heading", { name: title, exact: true });
    await expect(heading).toHaveAttribute("id", /\S/);
    await expect(region).toHaveAttribute(
      "aria-labelledby",
      (await heading.getAttribute("id"))!,
    );
  }
});

test("R3.b the head uses the site identity", async ({ page }) => {
  const { name, tagline, links } = JSON.parse(
    readFileSync(join(root, "content", "identity.json"), "utf8"),
  );
  const title = `${name} · RArgu OS`;
  await page.goto("/");
  await expect(page).toHaveTitle(title);
  await expect(page.locator('head meta[name="description"]')).toHaveAttribute(
    "content",
    tagline,
  );
  for (const [property, value] of Object.entries({
    type: "website",
    url: new URL(links.website).href,
    title,
    description: String(tagline),
  })) {
    await expect(
      page.locator(`head meta[property="og:${property}"]`),
    ).toHaveAttribute("content", value);
  }
});

for (const javaScriptEnabled of [true, false])
  test.describe(`021 R1, R2 with JavaScript ${javaScriptEnabled}`, () => {
    test.use({ javaScriptEnabled });
    test("three links, Resume over the others; no contact details", async ({
      page,
    }) => {
      const size = page.viewportSize()!;
      // 021 R2: also a short desktop and the smallest phone
      const extra = { 1280: [1280, 500], 360: [320, 568] }[size.width];
      for (const [width, height] of [
        [size.width, size.height],
        ...(extra ? [extra] : []),
      ]) {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        const toggle = page.locator(".railtoggle");
        if (await toggle.isVisible()) await toggle.click();
        const links = page.locator(".cta a");
        await expect(links.last()).toBeVisible();
        const boxes = await links.evaluateAll((els) =>
          els.map((e) => {
            const { top, left, width } = e.getBoundingClientRect();
            return { t: e.textContent!.trim(), top, left, w: width };
          }),
        );
        expectLinks(boxes);
        expect(boxes[0].left).toBeGreaterThanOrEqual(0);
        expect(boxes[0].left + boxes[0].w).toBeLessThanOrEqual(width);
        await expectNoContactOnPage(page);
      }
    });
  });
