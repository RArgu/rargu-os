// 015 R3.a: the leak scanner finds the address in any file, and fails on bad parts.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  addressFrom,
  findLeaks,
  noEmailLeak,
  scan,
} from "../../scripts/check-no-email.ts";

function dir(): string {
  const d = mkdtempSync(join(tmpdir(), "no-email-"));
  mkdirSync(join(d, "assets"));
  return d;
}

describe("015 R3.a scripts/check-no-email.ts", () => {
  it("joins the two parts", () => {
    const d = dir();
    writeFileSync(join(d, "id.json"), '{"emailParts":["a.b","c.test"]}');
    expect(addressFrom(join(d, "id.json"))).toBe("a.b@c.test");
  });
  it.each(["{}", '{"emailParts":["a"]}', '{"emailParts":["a",""]}'])(
    "fails on bad parts %s",
    (json) => {
      const d = dir();
      writeFileSync(join(d, "id.json"), json);
      expect(() => addressFrom(join(d, "id.json"))).toThrow(/emailParts/);
    },
  );
  it("reports files with the address, in any asset type and case", () => {
    const d = dir();
    writeFileSync(join(d, "index.html"), "<p>no address; a.b and c.test</p>");
    writeFileSync(join(d, "assets", "x.js"), 'x="A.B@C.test"');
    writeFileSync(join(d, "assets", "x.map"), "a.b@c.test");
    expect(scan([d], "a.b@c.test")).toEqual([
      join(d, "assets", "x.js"),
      join(d, "assets", "x.map"),
    ]);
  });
  it("fails when a path is missing (not `clean`)", () => {
    expect(() => scan([join(tmpdir(), "no-such-015")], "a@b.c")).toThrow();
  });
});

// the command line: clean, LEAK, ERROR; never the address in its output
describe("015 R3.a check-no-email command", () => {
  const cli = join(import.meta.dirname, "../../scripts/check-no-email.ts");
  const run = (args: string[], cwd?: string) =>
    spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
  const setup = (built: string) => {
    const d = dir();
    writeFileSync(join(d, "id.json"), '{"emailParts":["a.b","c.test"]}');
    writeFileSync(join(d, "assets", "x.js"), built);
    return d;
  };
  it("prints clean when no file has the address or its local part", () => {
    const d = setup('x=/c/.test("c.test")');
    const r = run([join(d, "assets"), "--email", join(d, "id.json")]);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("clean");
  });
  it("prints LEAK and the file name, not the address", () => {
    const d = setup('x="a.b@c.test"');
    const r = run([join(d, "assets"), "--email", join(d, "id.json")]);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^LEAK in 1 file/);
    expect(r.stdout).toContain("x.js");
    expect(r.stdout + r.stderr).not.toContain("a.b@c.test");
  });
  it("prints ERROR on a missing path or a malformed email file", () => {
    const d = setup("");
    const missing = run([join(d, "nope"), "--email", join(d, "id.json")]);
    expect(missing.status).toBe(1);
    expect(missing.stdout).toMatch(/^ERROR/);
    writeFileSync(join(d, "id.json"), '{"emailParts":["a.b","c.test"');
    const bad = run([join(d, "assets"), "--email", join(d, "id.json")]);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toMatch(/^ERROR id\.json: bad or missing/);
    expect(bad.stdout + bad.stderr).not.toMatch(/a\.b|c\.test/);
  });
  it("--tracked without the email file is an error, not clean", () => {
    const d = setup("");
    const r = run(["--tracked", "--email", join(d, "none.json")], d);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^ERROR/);
  });
  it("--tracked finds the local part in a tracked file", () => {
    const d = setup("");
    execFileSync("git", ["init", "-q"], { cwd: d });
    writeFileSync(join(d, "notes.md"), "ask a.b about it");
    execFileSync("git", ["add", "notes.md"], { cwd: d });
    const r = run(["--tracked", "--email", join(d, "id.json")], d);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("notes.md");
  });
});

// every build runs the scan (vite.config.ts): the plugin throws on a leak
describe("015 R3.a, R9.a noEmailLeak build plugin", () => {
  const close = (outDir: string, emailFile: string) => {
    const p = noEmailLeak({ emailFile });
    (p.configResolved as (c: unknown) => void)({
      root: "/",
      build: { outDir },
    });
    (p.closeBundle as () => void)();
  };
  it("passes a clean build, fails one with the address", () => {
    const d = dir();
    writeFileSync(join(d, "id.json"), '{"emailParts":["a.b","c.test"]}');
    writeFileSync(join(d, "assets", "x.js"), '/x/.test(y);d="c.test"');
    expect(() => close(join(d, "assets"), join(d, "id.json"))).not.toThrow();
    writeFileSync(join(d, "assets", "y.html"), "a.b@c.test");
    expect(() => close(join(d, "assets"), join(d, "id.json"))).toThrow(
      /email LEAK in 1 built file/,
    );
  });
  it("does not judge an older build on the disk when the build is in memory", () => {
    const d = dir();
    writeFileSync(join(d, "old.html"), "<a data-mail>");
    const p = noEmailLeak({ emailFile: join(d, "none.json") });
    (p.configResolved as (c: unknown) => void)({
      root: "/",
      build: { outDir: d, write: false },
    });
    expect(p.closeBundle as () => void).not.toThrow();
  });
  it("021 R3 fails on the local part alone (split parts)", () => {
    const d = dir();
    writeFileSync(join(d, "id.json"), '{"emailParts":["a.b","c.test"]}');
    writeFileSync(join(d, "assets", "x.html"), 'data-u="a.b" data-d="c.test"');
    expect(() => close(join(d, "assets"), join(d, "id.json"))).toThrow(/LEAK/);
  });
  it.each(["<a data-mail>", '<a href="mailto:x">', '<a href="tel:+1">'])(
    "021 R1 fails on %s without the local email file",
    (html) => {
      const d = dir();
      const none = join(d, "none.json");
      writeFileSync(join(d, "assets", "x.js"), 'ok = ["mailto:", "tel:"]');
      writeFileSync(join(d, "assets", "x.html"), "<p>hotel: open</p>");
      expect(findLeaks([d], none)).toEqual([]);
      expect(() => close(join(d, "assets"), none)).not.toThrow();
      writeFileSync(join(d, "assets", "y.json"), JSON.stringify({ html }));
      expect(() => close(join(d, "assets"), none)).toThrow(/LEAK in 1/);
    },
  );
});
