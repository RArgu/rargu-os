// 021 R1, R3: fail when the owner's email, an email link or a phone link is in the
// built site. Usage: node scripts/check-no-email.ts dist README.md [--tracked] [--email path]
// The address comes from content/private/email.local.json (git-ignored). Its local
// part alone is a leak, so split or encoded addresses are found too. No file: only
// the link check runs. --tracked also looks for the local part in every tracked file.
// Prints `clean`, or `LEAK` with file names, or `ERROR` (exit 1). The address
// is never printed. A read error is an error, not `clean`.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";
import { EMAIL_FILE, readEmail } from "./email-parts.ts";

/** The address from the local file's `emailParts`; throws on bad parts. */
export function addressFrom(emailPath: string): string {
  const p = readEmail(emailPath);
  if (!p) throw new Error(`${basename(emailPath)}: missing`);
  return `${p[0]}@${p[1]}`;
}

function files(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

/** Files under `paths` (any type, read as bytes) that contain a needle. */
export function scan(paths: string[], ...needles: string[]): string[] {
  const all = needles.map((n) => n.toLowerCase());
  return paths.flatMap(files).filter((f) => {
    const text = readFileSync(f).toString("latin1").toLowerCase();
    return all.some((n) => text.includes(n));
  });
}

/** 021 R1, R3: files under `paths` with the local part of the address, or HTML
 * and JSON files with an email or phone link. (Scripts may name `mailto:`: the
 * apps' link filter does.) */
export function findLeaks(paths: string[], emailFile = EMAIL_FILE): string[] {
  const links = paths
    .flatMap(files)
    .filter(
      (f) =>
        /\.(html|json)$/i.test(f) &&
        /data-mail|mailto:|\btel:/i.test(readFileSync(f, "utf8")),
    );
  const local = existsSync(emailFile)
    ? scan(paths, addressFrom(emailFile).split("@")[0])
    : [];
  return [...new Set([...links, ...local])];
}

/** A Vite plugin that runs the check on every build. */
export function noEmailLeak({ emailFile = EMAIL_FILE } = {}): Plugin {
  let outDir = "dist";
  let write = true;
  return {
    name: "no-email-leak",
    apply: "build",
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
      write = c.build.write !== false;
    },
    closeBundle() {
      // an in-memory build (a unit test) leaves an older build on the disk
      if (!write) return;
      const hits = findLeaks([outDir], emailFile);
      if (hits.length)
        throw new Error(
          `email LEAK in ${hits.length} built file(s): ${hits.join(", ")}`,
        );
    },
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const args = process.argv.slice(2);
    const take = (flag: string): string | undefined => {
      const at = args.indexOf(flag);
      return at >= 0 ? args.splice(at, 2)[1] : undefined;
    };
    const emailPath = resolve(take("--email") ?? EMAIL_FILE);
    const tracked = args.includes("--tracked");
    const paths = args.filter((a) => a !== "--tracked");
    if (!tracked && !paths.length) throw new Error("no paths given");
    const hits = findLeaks(
      paths.map((a) => resolve(a)),
      emailPath,
    );
    const known = existsSync(emailPath);
    if (tracked && !known) throw new Error("--tracked needs the email file");
    if (tracked) {
      const list = execFileSync("git", ["ls-files"], { encoding: "utf8" })
        .split("\n")
        .filter((f) => f && existsSync(f));
      hits.push(...scan(list, addressFrom(emailPath).split("@")[0]));
    }
    if (hits.length) {
      console.log(`LEAK in ${hits.length} file(s):\n${hits.join("\n")}`);
      process.exit(1);
    }
    console.log(
      known ? "clean" : "clean (links only: no local email file to compare)",
    );
  } catch (e) {
    console.log(`ERROR ${(e as Error).message}`);
    process.exit(1);
  }
}
