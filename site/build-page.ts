import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { EMAIL_FILE, readEmail } from "../scripts/email-parts.ts";
import { esc, siteHead } from "../scripts/site-identity.ts";
import {
  chipColours,
  colourOf,
  inks,
  loadColours,
} from "../scripts/stack-colours.ts";

const site = import.meta.dirname;
const content = resolve(site, "..", "content");
const projects = join(content, "projects");

// R2: project file and window id, in sheet order.
const ALLOWLIST = [
  ["castlesiege", "castlesiege"],
  ["castlewars", "castlewars"],
  ["pentimento", "pentimento"],
  ["instacad", "instacad"],
  ["focused-web-crawler", "crawler"],
  ["polymarket-insider-trading", "insider"],
] as const;

const STATUS = {
  playable: ["Playable", "play"],
  "in-progress": ["In progress", "wip"],
  planning: ["Planning", "wip"],
  "demo-coming": ["Demo coming", "demo"],
} as const;

function frontmatter(src: string) {
  const meta: Record<string, string | string[]> = {};
  const block = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!block) return meta;
  const unquote = (v: string) => v.trim().replace(/^(["'])(.*)\1$/, "$2");
  let list: string[] | undefined;
  for (const line of block[1].split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && list) {
      list.push(unquote(item[1]));
      continue;
    }
    const field = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!field) continue;
    const [, key, raw] = field;
    const value = raw.trim();
    list = undefined;
    if (!value) {
      list = [];
      meta[key] = list;
    } else if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      meta[key] = inner ? inner.split(",").map(unquote) : [];
    } else {
      meta[key] = unquote(value);
    }
  }
  return meta;
}

function isWeb(link: string) {
  try {
    return ["https:", "http:"].includes(new URL(link).protocol);
  } catch {
    return false;
  }
}

export function loadProjects(dir = projects, table = loadColours()) {
  return ALLOWLIST.map(([name, id]) => {
    const file = `${name}.md`;
    const meta = frontmatter(readFileSync(join(dir, file), "utf8"));
    const fail = (field: string): never => {
      throw new Error(`${file}: bad or missing "${field}"`);
    };
    const text = (field: string) => {
      const v = meta[field];
      return typeof v === "string" && v.trim() && v !== "|" && v !== ">"
        ? v
        : fail(field);
    };
    const list = (field: string) => {
      const v = meta[field] ?? [];
      return Array.isArray(v) ? v : fail(field);
    };
    const stack = list("stack");
    for (const chip of stack) colourOf(table, chip, file);
    const links = list("links");
    if (!links.every(isWeb)) fail("links");
    const status = text("status");
    if (!Object.hasOwn(STATUS, status)) fail("status");
    const title = text("title");
    return {
      id,
      title,
      short: Object.hasOwn(meta, "short") ? text("short") : title,
      year: text("year"),
      status: status as keyof typeof STATUS,
      summary: text("summary"),
      stack,
      links,
    };
  });
}

export function buildPage() {
  const table = loadColours();
  loadProjects(projects, table);
  // R15.c: the default inks belong to the old sheet.
  chipColours(table, inks(readFileSync(join(site, "src", "site.css"), "utf8")));
  const identity = JSON.parse(
    readFileSync(join(content, "identity.json"), "utf8"),
  );
  const html = readFileSync(join(site, "page.html"), "utf8");
  const parts = readEmail(process.env.DPOS_EMAIL ?? EMAIL_FILE);
  const mail = parts
    ? `<a data-mail data-u="${esc(parts[0])}" data-d="${esc(parts[1])}" hidden>Email</a>`
    : "";
  return siteHead(html, identity)
    .replace("<!-- panel -->", () => mail)
    .replace("<!-- windows -->", "");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  writeFileSync(join(site, "index.html"), buildPage());
}
