import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import type { Request } from "@playwright/test";
import { expect, test } from "../e2e/helpers";
import {
  apps,
  edit,
  endgame,
  hot,
  markItem,
  sheet,
  startButton,
  ready,
  win,
} from "./app-steps";
import { hasAudio } from "./audio";

const dist = "dist-site";
const icons = {
  castlesiege: ["new-16", "undo-16"],
  music: ["play-16", "play-pattern-16", "stop-16", "loop-16"],
  paint: [
    "pencil",
    "eraser",
    "fill",
    "line",
    "rect",
    "ellipse",
    "select",
    "picker",
  ].map((tool) => "tool-" + tool),
  notes: [],
};

// requests.spec.ts R5.a and page.spec.ts R1.c. Resolve hashes before watching the browser.
function assets() {
  const files = readdirSync(dist + "/assets");
  const nameOf = (url: string) =>
    url.replace(/^\/assets\//, "").replace(/-[\w-]{8}\./, ".");
  function file(name: string) {
    const matches = files.filter((f) => nameOf(f) === name);
    expect(matches, name).toHaveLength(1);
    return "/assets/" + matches[0];
  }
  function entry(path: string) {
    const html = readFileSync(dist + path + "index.html", "utf8");
    const urls = [
      ...html.matchAll(
        /<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/(?:index|page|engine)-[\w-]{8}\.(?:js|css))"/g,
      ),
    ].map((m) => m[1]);
    const names = ["index.js", "index.css"];
    if (path !== "/") names.push("page.js", "page.css");
    if (path === "/apps/music/") names.push("engine.js");
    expect(urls.map(nameOf).sort()).toEqual(names.sort());
    return urls;
  }
  return { file, entry };
}

async function size(name: string, requests: Request[], limit: number) {
  let bytes = 0;
  for (const r of requests) {
    const response = await r.response();
    expect(response?.status(), r.url()).toBe(200);
    bytes += gzipSync(await response!.body(), { level: 9 }).length;
  }
  console.log(
    name + " JS and CSS: " + bytes + " bytes gzip (limit " + limit + " KiB)",
  );
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThanOrEqual(limit * 1024);
}

// castlesiege-sheet.spec.ts R5 search, R7.a theme and victory. quick-tools-music.spec.ts R6.a demo.
// One fresh context per app. A cached Music engine must never mask an early CastleSiege import.
for (const id of apps) {
  test(
    "019 R3.a R15.a Go/no-go 1 " +
      id +
      " requests only its own files and leaves storage empty",
    async ({ page, context, baseURL, browserName }) => {
      const origin = new URL(baseURL!).origin;
      const { file, entry } = assets();
      const path = "/apps/" + id + "/";
      const scripts = entry(path);
      const engine = file("engine.js");
      const bot = file("bot-worker.js");
      const theme = file("castlesiege-theme.trk");
      const victory = file("castlesiege-victory.trk");
      const demo = file("demo.trk");
      const fonts = [
        ...["400", "600"].map((weight) =>
          file("instrument-sans-latin-" + weight + "-normal.woff2"),
        ),
        ...["PixelOperator", "PixelOperator-Bold", "PixelOperatorMono"].map(
          (name) => file(name + ".ttf"),
        ),
      ];
      const paper = new Set([
        "/",
        ...entry("/"),
        ...fonts,
        file("instrument-sans-latin-500-normal.woff2"),
        ...[
          "castlewars",
          "crawler",
          "pentimento",
          "insider",
          "instacad",
        ].flatMap((name) => [file(name + ".js"), file(name + ".css")]),
        ...readdirSync(dist + "/stills").map((f) => "/stills/" + f),
        ...[
          "swordsman",
          "spearman",
          "hammerman",
          "archer",
          "knight",
          "wizard",
        ].map((unit) => "/castlewars/" + unit + ".png"),
        "/media/instacad-poster.webp",
      ]);
      const allowed = new Set([
        ...scripts,
        ...fonts,
        ...icons[id].map((name) => file(name + ".png")),
      ]);
      if (id === "music") allowed.add(demo);

      const requests: Request[] = [];
      context.on("request", (r) => requests.push(r));
      await context.route(
        (url) => url.origin !== origin,
        (r) => r.abort(),
      );
      const forFile = (asset: string) =>
        requests.filter((r) => r.url() === origin + asset);
      await sheet(page);
      // quick-tools-notes.spec.ts R9. Focus reveals each still without pressing Start.
      for (const name of apps) {
        await startButton(win(page, name));
        await expect(page.locator("iframe")).toHaveCount(0);
      }
      const region = win(page, id);
      const button = await startButton(region);
      const start = requests.length;
      await button.press("Enter");
      const app = await ready(region);
      await expect(app.locator("html")).toHaveAttribute("data-state", "ready");
      const initial = requests.filter((r) =>
        scripts.some((url) => r.url() === origin + url),
      );
      expect(new Set(initial.map((r) => r.url()))).toEqual(
        new Set(scripts.map((url) => origin + url)),
      );
      if (browserName === "chromium") await size(id, initial, 45);
      const lazy = new Map<string, number>();
      if (id === "castlesiege") {
        // Selecting a piece is still the visitor's turn.
        await app.locator('[data-cell="4,2"]').press("Enter");
        const move = app.locator('[data-cell="4,3"].t-move');
        await expect(move).toBeVisible();
        lazy.set(bot, requests.length);
        await move.press("Enter");
        await expect(app.locator(".cs-moves li")).toHaveCount(2);
        expect(forFile(bot)).toHaveLength(1);
        if (browserName === "chromium")
          await size("bot Worker", forFile(bot), 15);
        const chooser = page.waitForEvent("filechooser");
        await app.locator(".cs").press("Control+o");
        await (
          await chooser
        ).setFiles({
          name: "end.siege",
          mimeType: "application/json",
          buffer: Buffer.from(hot(endgame)),
        });
        await expect(app.locator(".cs-moves li")).toHaveCount(6);
        await app
          .getByRole("button", { name: "Options", exact: true })
          .press("ArrowDown");
        const menu = app.getByRole("menu");
        await markItem(menu, "Music");
        lazy.set(engine, requests.length);
        lazy.set(theme, requests.length);
        const loaded = page.waitForEvent(
          "requestfinished",
          (r) => r.url() === origin + theme,
        );
        await menu.press("Enter");
        await loaded;
        await app.locator('[data-cell="4,7"]').press("Enter");
        const attack = app.locator('[data-cell="3,8"].t-attack');
        await expect(attack).toBeVisible();
        lazy.set(victory, requests.length);
        const won = page.waitForEvent(
          "requestfinished",
          (r) => r.url() === origin + victory,
        );
        await attack.press("Enter");
        await expect(app.locator(".cs-victory")).toBeVisible();
        await won;
      } else {
        const kept = await edit(app, id);
        await kept();
        if (id === "music") {
          expect(forFile(demo)).toHaveLength(1);
          if (await hasAudio(page)) {
            await app
              .getByRole("button", { name: "Play", exact: true })
              .press("Enter");
            await expect(app.locator(".trk-row.play")).toHaveCount(1);
            await app
              .getByRole("button", { name: "Stop", exact: true })
              .press("Enter");
            await expect(app.locator(".trk-row.play")).toHaveCount(0);
          }
        }
      }

      // All frames share the origin and the same top-level browsing context.
      expect(
        await page.evaluate(async () => ({
          local: localStorage.length,
          session: sessionStorage.length,
          databases: await indexedDB.databases(),
        })),
      ).toEqual({ local: 0, session: 0, databases: [] });
      expect(forFile(path)).toHaveLength(1);
      for (const asset of lazy.keys())
        expect(forFile(asset), asset).toHaveLength(1);
      for (const [i, r] of requests.entries()) {
        const url = new URL(r.url());
        expect(url.origin, url.href).toBe(origin);
        expect(r.method(), url.href).toBe("GET");
        const asset = url.href.slice(origin.length);
        const earliest = lazy.get(asset);
        if (earliest !== undefined) {
          expect(i, "Early " + asset).toBeGreaterThanOrEqual(earliest);
          if (asset !== bot) expect(r.frame().url()).toBe(origin + path);
        } else if (asset === path)
          expect(i, "Before Start").toBeGreaterThanOrEqual(start);
        else if (r.frame() === page.mainFrame()) {
          expect(paper.has(asset), asset).toBe(true);
          continue;
        } else {
          expect(i, "Before Start: " + asset).toBeGreaterThanOrEqual(start);
          expect(r.frame().url()).toBe(origin + path);
          expect(allowed.has(asset), asset).toBe(true);
        }
        expect([200, 304], asset).toContain((await r.response())?.status());
      }
    },
  );
}
