// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildPage, loadProjects } from "../../../site/build-page.ts";
import { initMail } from "../../../site/src/email.ts";

const fixture = resolve(
  import.meta.dirname,
  "../../fixtures/sheet-content/email.json",
);
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "site page "));
  vi.stubEnv("DPOS_EMAIL", join(dir, "missing.json"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

it("R1.b names the project file and the missing summary", () => {
  writeFileSync(
    join(dir, "castlesiege.md"),
    "---\ntitle: Siege\nyear: 2026\nstatus: playable\n---\n",
  );
  expect(() => loadProjects(dir)).toThrow(/castlesiege\.md.*summary/);
});

it("R2 loads only the six projects in sheet order", () => {
  expect(loadProjects().map((p) => p.id)).toEqual([
    "castlesiege",
    "castlewars",
    "pentimento",
    "instacad",
    "crawler",
    "insider",
  ]);
});

it("R4.c omits the Email link when the file is missing", () => {
  expect(buildPage()).not.toMatch(/data-mail|>Email<|mailto:/);
});

it("R4 keeps the two parts on a hidden link without the address", () => {
  vi.stubEnv("DPOS_EMAIL", fixture);
  const html = buildPage();
  expect(html).toContain(
    '<a data-mail data-u="test" data-d="example.invalid" hidden>Email</a>',
  );
  expect(html).not.toContain("test@example.invalid");
});

it("R4 keeps the Email label even with the old show attribute", () => {
  vi.stubEnv("DPOS_EMAIL", fixture);
  const { document } = new JSDOM(buildPage()).window;
  const link = document.querySelector<HTMLAnchorElement>("a[data-mail]")!;
  link.dataset.mail = "show";
  initMail(document);
  expect(link.textContent).toBe("Email");
  expect(link.href).toBe("mailto:test@example.invalid");
});
