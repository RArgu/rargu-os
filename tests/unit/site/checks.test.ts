// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkBuild, checkEmail, checkSize } from "../../../site/checks.ts";

let root: string;
let dir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "site checks "));
  dir = join(root, "dist-site");
  mkdirSync(join(dir, "assets"), { recursive: true });
  vi.stubEnv(
    "DPOS_EMAIL",
    resolve(import.meta.dirname, "../../fixtures/sheet-content/email.json"),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true });
});

it.each(["@", "&#64;", "&#x40;", "%40"])(
  "R4.a reports every file with %s in the address",
  (at) => {
    const leak = `test${at}example.invalid`;
    writeFileSync(join(dir, "index.html"), leak);
    writeFileSync(join(dir, "assets", "image.bin"), leak);
    expect(() => checkEmail(dir)).toThrow(/image\.bin/);
    expect(() => checkEmail(dir)).toThrow(/index\.html/);
    expect(() => checkEmail(dir)).not.toThrow(/test.*example\.invalid/);
    expect(() => checkBuild(root)).toThrow(/email LEAK/);
    expect(existsSync(dir)).toBe(false);
  },
);

it("R4.a keeps the rejection and reports a cleanup failure", () => {
  writeFileSync(join(dir, "index.html"), "test@example.invalid");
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
