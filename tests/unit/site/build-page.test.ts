// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildPage, loadProjects } from "../../../site/build-page.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "site page "));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

const project =
  "---\ntitle: Siege\nyear: 2026\nstatus: playable\nsummary: Game\nstack: []\nlinks: []\n---\n";

it.each(["summary", "links", "stack"])(
  "R1.b names the project file and the missing %s",
  (field) => {
    writeFileSync(
      join(dir, "castlesiege.md"),
      project.replace(new RegExp(`^${field}:.*\\n`, "m"), ""),
    );
    expect(() => loadProjects(dir)).toThrow(
      `castlesiege.md: bad or missing "${field}"`,
    );
  },
);

it("R1.b accepts explicit empty links and stack lists", () => {
  for (const name of [
    "castlesiege",
    "castlewars",
    "pentimento",
    "instacad",
    "focused-web-crawler",
    "polymarket-insider-trading",
  ])
    writeFileSync(join(dir, name + ".md"), project);
  expect(loadProjects(dir)[0]).toMatchObject({ links: [], stack: [] });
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

it("021 R1 has no Email link", () => {
  expect(buildPage()).not.toMatch(/data-mail|>Email<|mailto:/);
});
