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
import { LAYOUT } from "./src/layout.ts";

const site = import.meta.dirname;
const content = resolve(site, "..", "content");
const projects = join(content, "projects");

// R2: the layout is the allowlist. Two file names differ from their window IDs.
const PROJECT_FILES: Record<string, string> = {
  crawler: "focused-web-crawler",
  insider: "polymarket-insider-trading",
};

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
  return LAYOUT.filter((s) => !s.tool).map(({ id }) => {
    const file = `${PROJECT_FILES[id] ?? id}.md`;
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

type Project = ReturnType<typeof loadProjects>[number];
type Tints = ReturnType<typeof chipColours>;
const ext = 'target="_blank" rel="noopener"';

function panel(
  list: Project[],
  links: { github: string; linkedin: string },
  mail: string,
) {
  for (const key of ["github", "linkedin"] as const) {
    if (!isWeb(links?.[key]))
      throw new Error(`identity.json: bad or missing "links.${key}"`);
  }
  const go = list.map(
    (p) =>
      `<button type="button" data-go="${p.id}">${esc(p.short)} <em>${STATUS[p.status][1]}</em></button>`,
  );
  const tools = LAYOUT.filter((s) => s.tool).map(({ id, tool }) => {
    // R1.c, R11: reuse the tiny icons without shipping the old sheet folder.
    const icon = readFileSync(
      join(site, "..", "public", "sheet", `${id}.png`),
      "base64",
    );
    return `<button type="button" class="app" data-go="${id}"><img src="data:image/png;base64,${icon}" alt="" width="32" height="32">${esc(tool!)}</button>`;
  });
  return `<div class="cta">
          <a class="primary" href="/resume" ${ext}>Resume ↗</a>
          <a href="${esc(links.github)}" ${ext}>GitHub</a>
          <a href="${esc(links.linkedin)}" ${ext}>LinkedIn</a>
          ${mail}
        </div>
        <nav class="index" aria-label="Go to">${go.join("")}</nav>
        <div class="index"><h2>Quick tools</h2><div class="apps">${tools.join("")}</div></div>`;
}

function linkText(url: string, links: string[]) {
  const u = new URL(url);
  if (u.hostname !== "github.com") return u.hostname;
  const repos = links.filter((l) => new URL(l).hostname === "github.com");
  return repos.length > 1 ? u.pathname.split("/").pop()! : "repo";
}

function about(p: Project, tints: Tints) {
  const [status, tag] = STATUS[p.status];
  const chips = p.stack.map((name) => {
    const t = tints.get(name);
    const style = t ? ` style="--chip-l:${t.light};--chip-d:${t.dark}"` : "";
    return `<span class="chip"${style}>${esc(name)}</span>`;
  });
  const links = p.links.map(
    (url) =>
      `<a href="${esc(url)}" ${ext}>${esc(linkText(url, p.links))} ↗</a>`,
  );
  return `<div class="about">
        <div class="phead"><h2 id="${p.id}-title">${esc(p.title)}</h2><span class="yr">${esc(p.year)}</span><span class="status ${tag}">${status}</span></div>
        <p class="blurb">${esc(p.summary)}</p>
        <div class="meta">${chips.join("")}${links.join("")}</div>
      </div>`;
}

// R16: the footers match the states in the stills.
const FOOT: Record<string, string[]> = {
  castlewars: ["idle", "6 units · 19–21 frames each"],
  pentimento: ["Sketch of the planned agent CLI · nothing built yet"],
  instacad: ["rover.py · 10 parts · print checks", "chassis_length 100 → 120"],
  crawler: [
    "58 pages · precision shown per strategy",
    "✓ relevant · ✗ rejected",
  ],
  insider: ["t = 159h of 160h", "dot size = trade size"],
};

// D8: one unit per pixel at the desktop button size.
const barPaths = {
  grip: "M3 1h2v2H3zM7 1h2v2H7zM3 5h2v2H3zM7 5h2v2H7zM3 9h2v2H3zM7 9h2v2H7z",
  house: "M5 0h2v2h2v2h2v1h1v2h-2v4H7V7H5v4H2V7H0V5h1V4h2V2h2z",
  maximize: "M0 1h4v2H2v2H0zM8 1h4v4h-2V3H8zM0 7h2v2h2v2H0zM10 7h2v4H8V9h2z",
  restore: "M4 0h8v7h-2V2H4zM0 4h8v7H0zM2 6v3h4V6z",
};

function barIcon(name: keyof typeof barPaths) {
  return `<svg class="${name}" viewBox="0 0 12 12" width="12" height="12" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" focusable="false"><path d="${barPaths[name]}"/></svg>`;
}

function windows(list: Project[], tints: Tints) {
  return LAYOUT.map(({ id, tool, x, y, w, h, bar, alt, demoH }) => {
    const project = list.find((p) => p.id === id);
    const name = esc(project?.title ?? tool!);
    const title = project
      ? `<span class="t">${esc(bar)}</span>`
      : `<h2 class="t" id="${id}-title" aria-label="${name}">${esc(bar)}</h2>`;
    const footer = FOOT[id]
      ?.map((text) => `<span>${esc(text)}</span>`)
      .join("");
    return `<section class="sheet-win" data-win="${id}" tabindex="0" role="region" aria-labelledby="${id}-title" style="--x:${x}px;--y:${y}px;--w:${w}px;--h:${h}px">
      <div class="bar">
        ${barIcon("grip")}${title}
        <button type="button" class="home" aria-label="Send ${name} home">${barIcon("house")}</button>
        <button type="button" class="expand" aria-label="Expand ${name}" hidden>${barIcon("maximize")}${barIcon("restore")}</button>
      </div>
      ${project ? about(project, tints) : ""}
      <div class="demo-area"><picture><source srcset="/stills/${id}-dark.jpg" media="(prefers-color-scheme: dark)"><img src="/stills/${id}.jpg" width="${w - 4}" height="${demoH}" loading="lazy" alt="${esc(alt)}"></picture></div>
      ${footer ? `<div class="wfoot">${footer}</div>` : ""}
    </section>`;
  }).join("\n");
}

export function buildPage() {
  const table = loadColours();
  const list = loadProjects(projects, table);
  // R15.c: the default inks belong to the old sheet.
  const tints = chipColours(
    table,
    inks(readFileSync(join(site, "src", "site.css"), "utf8")),
  );
  const identity = JSON.parse(
    readFileSync(join(content, "identity.json"), "utf8"),
  );
  const html = readFileSync(join(site, "page.html"), "utf8");
  const parts = readEmail(process.env.DPOS_EMAIL ?? EMAIL_FILE);
  const mail = parts
    ? `<a data-mail data-u="${esc(parts[0])}" data-d="${esc(parts[1])}" hidden>Email</a>`
    : "";
  return siteHead(html, identity)
    .replace("<!-- panel -->", () => panel(list, identity.links, mail))
    .replace("<!-- windows -->", () => windows(list, tints));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  writeFileSync(join(site, "index.html"), buildPage());
}
