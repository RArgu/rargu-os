// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkBuild, checkEmail, checkSize } from "../../../site/checks.ts";
import { buildPage } from "../../../site/build-page.ts";
import { demoEntries } from "../../../site/demo-entries.ts";

let root: string;
let dir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "site checks "));
  dir = join(root, "dist-site");
  mkdirSync(join(dir, "assets"), { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

it.each(["@", "&#64;", "&#x40;", "%40"])(
  "R4.a reports every file with %s in the address",
  (at) => {
    const file = join(root, "email.json");
    writeFileSync(file, '{"emailParts":["a.person","example.invalid"]}');
    const leak = `a.person${at}example.invalid`;
    writeFileSync(join(dir, "index.html"), leak);
    writeFileSync(join(dir, "assets", "image.bin"), leak);
    expect(() => checkEmail(dir, file)).toThrow(/image\.bin/);
    expect(() => checkEmail(dir, file)).toThrow(/index\.html/);
    expect(() => checkEmail(dir, file)).not.toThrow(/a\.person/);
  },
);

it("021 R1 rejects and removes a build with an email link", () => {
  writeFileSync(join(dir, "index.html"), '<a href="mailto:x@y.invalid">');
  expect(() => checkBuild(root)).toThrow(/email LEAK/);
  expect(existsSync(dir)).toBe(false);
});

it("R4.a keeps the rejection and reports a cleanup failure", () => {
  writeFileSync(join(dir, "index.html"), "mailto:test@example.invalid");
  const remove = vi.fn(() => {
    throw new Error("EBUSY");
  });
  expect(() => checkBuild(root, remove)).toThrow(
    /email LEAK.*index\.html.*EBUSY/,
  );
  expect(remove).toHaveBeenCalledWith(dir, { recursive: true, force: true });
});

it("counts each initial file once, including static imports and preloads", () => {
  writeFileSync(
    join(dir, "index.html"),
    `
    <script src="/assets/main.js" type="module"></script>
    <script type="module">import "./assets/inline.js";</script>
    <style>@import "./assets/inline.css";</style>
    <link rel="modulepreload" href="/assets/preload.js">
    <link rel="stylesheet" href="./assets/main.css">`,
  );
  const assets = {
    "main.js": 'import "./dep.js"; import("./lazy.js");',
    "dep.js": 'export { x } from "./shared.js";',
    "shared.js": "export const x = 1;",
    "preload.js": 'import "./shared.js";',
    "inline.js": 'import "./main.js";',
    "inline.css": "body { margin: 0; }",
    "main.css": '@import "./colors.css";',
    "colors.css": ":root { color: red; }",
  };
  let bytes = 0;
  for (const [file, text] of Object.entries(assets)) {
    writeFileSync(join(dir, "assets", file), text);
    bytes += gzipSync(text).length;
  }
  expect(checkSize(dir)).toBe(bytes);
  checkBuild(root);
  expect(existsSync(join(dir, "index.html"))).toBe(true);
});

function demoBuild() {
  const index = join(dir, "index.html");
  const manifest = join(dir, "manifest.json");
  const entries: Record<string, { file: string }> = {};
  for (const { id, js, css } of demoEntries) {
    entries[js] = { file: `assets/${id}-hash.js` };
    entries[css] = { file: `assets/${id}-hash.css` };
  }
  for (const { file } of Object.values(entries))
    writeFileSync(join(dir, file), "/* lazy */");
  writeFileSync(manifest, JSON.stringify(entries));
  writeFileSync(index, buildPage().replace("/src/main.ts", "/assets/main.js"));
  const main = "export {};";
  writeFileSync(join(dir, "assets/main.js"), main);
  return { index, manifest, main };
}

it("018 R3.c rejects a built demo that statically imports another chunk", () => {
  demoBuild();
  writeFileSync(
    join(dir, "assets/castlewars-hash.js"),
    'import "./motion.js";',
  );
  expect(() => checkBuild(root)).toThrow(/castlewars-hash\.js.*motion\.js/);
  expect(existsSync(dir)).toBe(false);
});

it("018 R3, R8 links the lazy entries without adding static requests", () => {
  const { index, manifest, main } = demoBuild();
  checkBuild(root);
  const html = readFileSync(index, "utf8");
  for (const { id } of demoEntries)
    expect(html).toContain(
      `data-js="/assets/${id}-hash.js" data-css="/assets/${id}-hash.css"`,
    );
  expect(existsSync(manifest)).toBe(false);
  expect(checkSize(dir)).toBe(gzipSync(main).length);
});

it("018 R3 rejects an incomplete manifest and names the missing demo entry", () => {
  writeFileSync(join(dir, "index.html"), buildPage());
  writeFileSync(join(dir, "manifest.json"), "{}");
  expect(() => checkBuild(root)).toThrow("src/demos/castlewars.ts");
  expect(existsSync(dir)).toBe(false);
});

it("fails when two files together exceed 27 KiB gzip", () => {
  writeFileSync(
    join(dir, "index.html"),
    '<script type="module" src="app.js"></script>',
  );
  const data = Array.from({ length: 7500 }, (_, i) => i).join(",");
  writeFileSync(
    join(dir, "app.js"),
    `import "./dep.js"; export default [${data}]`,
  );
  writeFileSync(join(dir, "dep.js"), `export default [${data}]`);
  expect(() => checkSize(dir)).toThrow(/27 KiB/);
  expect(() => checkBuild(root)).toThrow(/27 KiB/);
  expect(existsSync(dir)).toBe(false);
});

it("019 Go/no-go 1 requires a CastleSiege Worker within 15 KiB gzip", () => {
  const page = join(dir, "apps", "castlesiege");
  mkdirSync(page, { recursive: true });
  for (const input of [dir, page])
    writeFileSync(join(input, "index.html"), "<main></main>");
  const file = join(dir, "assets", "bot-worker-hash.js");
  const keep = vi.fn();
  expect(() => checkBuild(root, keep)).toThrow(/one CastleSiege bot Worker/);
  const small = Array.from({ length: 5000 }, (_, i) => i).join(",");
  writeFileSync(file, small);
  checkBuild(root);
  writeFileSync(
    file,
    small + "," + Array.from({ length: 5000 }, (_, i) => i + 5000).join(","),
  );
  expect(() => checkBuild(root, keep)).toThrow(/Worker exceeds 15 KiB/);
  expect(keep).toHaveBeenCalledTimes(2);
});
