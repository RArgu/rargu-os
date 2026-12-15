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
import { appEntries } from "./app-entries.ts";
import { demoEntries } from "./demo-entries.ts";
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
      const v = meta[field];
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

// 018 R1, R3: keep the 017 footer values until the demo updates them.
const sketch = "Sketch of the planned agent CLI · nothing built yet";
const simulated =
  "Simulated demo. The interactive tool is planned and is not available here.";
const animations = ["idle", "walk", "attack", "victory", "death"]
  .map(
    (a, i) =>
      `<button type="button" data-anim="${a}" aria-pressed="${i === 0}">${a}</button>`,
  )
  .join("");
const columns = ["URL keywords", "static sim.", "adaptive sim.", "LLM judge"]
  .map(
    (name) =>
      `<div class="col"><h4><span>${name}</span><span>–</span></h4><ul></ul></div>`,
  )
  .join("");

// 018 R1: the still and the live element share a description before, during and after mount.
const descriptions: Record<string, { id: string; text: string }> = {
  instacad: {
    id: "ic-desc",
    text: "The chat asks for a small rover: a chassis, four wheels, two axles, a bumper, a battery and a motor, with the battery and the motor bought. The agent writes rover.py, runs it (10 parts, all valid closed solids) and runs the print checks: 8 printed parts fit the bed, the battery and the motor stay out of the print. In the viewer the visitor picks the top face of the chassis and asks to make it 20 mm longer. The agent reads the pick with get_selection and sets chassis_length from 100 to 120 mm; the viewer shows the longer chassis and a new history entry.",
  },
  insider: {
    id: "ins-sum",
    text: "Simulated price chart over 160 hours. The price is 21¢ at hour 0 and 23¢ at hour 117. The spike starts at hour 118: 84¢ by hour 123, 88¢ at hour 159. 4 trades flagged: $20k or more in the 14 hours before the spike.",
  },
};

const demos: Record<string, { body: string; footer: string; action?: string }> =
  {
    castlewars: {
      body: `<div class="cw">
        <div class="tb"><div class="cw-tabs" role="group" aria-label="Animation">${animations}</div><button type="button" class="cw-pause">pause</button></div>
        <div class="cw-stage"><canvas width="560" height="250" aria-label="Castle Wars unit animations"></canvas><div class="cw-state" role="status">Loading units…</div></div>
        <p class="cw-units">Top row: swordsman, spearman, hammerman · bottom row: archer, knight, wizard</p>
      </div>`,
      footer:
        '<span class="cw-info">idle</span><span>6 units · 19–21 frames each</span>',
    },
    pentimento: {
      body: `<div class="pent-demo">
        <div class="pent"><canvas role="img" aria-label="Sample image: the words SUMMER SALE over a sunset with hills"></canvas><div class="layers"></div></div>
        <div class="cmd" role="group" aria-label="Agent commands" tabindex="0"></div>
        <div class="tb"><button type="button"><span aria-hidden="true">▶</span> Run the agent</button><span class="sketch">${sketch}</span></div>
        <div class="sr" role="status"></div>
      </div>`,
      footer: `<span>${sketch}</span>`,
    },
    instacad: {
      body: `<div class="ic-demo">
        <div class="ic-stage">
          <video tabindex="-1" muted playsinline preload="none" width="1280" height="720" data-poster="/media/instacad-poster.webp" data-webm="/media/instacad-demo.webm" data-mp4="/media/instacad-demo.mp4" aria-label="Recording: an agent builds a 10-part rover in InstaCAD, runs print checks, and makes the picked chassis face 20 mm longer" aria-describedby="ic-cap ic-desc"></video>
          <p class="ic-state" role="status">The recording needs JavaScript.</p>
        </div>
        <div class="tb"><button type="button" class="ic-run" hidden><span aria-hidden="true">▶</span> Run the agent</button><span class="ic-cap" id="ic-cap">Reenacted chat · real InstaCAD viewer · no sound</span></div>
      </div>`,
      footer:
        "<span>rover.py · 10 parts · print checks</span><span>chassis_length 100 → 120</span>",
    },
    crawler: {
      action:
        '<button type="button" class="cr-pause" aria-label="Pause" hidden>❚❚</button>',
      body: `<div class="crawl-demo">
        <div class="crawl">${columns}</div>
        <p class="note">${simulated}</p>
      </div>`,
      footer:
        '<span class="cr-stat">58 pages · precision shown per strategy</span><span>✓ relevant · ✗ rejected</span>',
    },
    // 006 R9: summary and flagged trades from insiderMarket(7).
    insider: {
      action:
        '<button type="button" class="ins-replay" aria-label="Replay" hidden>↺</button>',
      body: `<div class="ins-demo">
        <div class="ins">
          <canvas width="900" height="420" role="img" aria-label="Price chart of an invented market, with its trades" aria-describedby="ins-sum"></canvas>
          <div class="flags">
            <span class="note" hidden>Wallets that bought big before the spike show up here.</span>
            <div><b>W-VXPY</b><br>$40k · 14h before</div><div><b>W-YSYL</b><br>$58k · 8h before</div>
            <div><b>W-BY2G</b><br>$27k · 5h before</div><div><b>W-KTYK</b><br>$58k · 3h before</div>
          </div>
        </div>
        <p class="note">${simulated}<br>It flags candidates and does not prove insider trading.</p>
      </div>`,
      footer:
        '<span class="ins-t">t = 159h of 160h</span><span>dot size = trade size</span>',
    },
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
    const app = appEntries.includes(id) ? ` data-app="${name}"` : "";
    const title = project
      ? `<span class="t">${esc(bar)}</span>`
      : `<h2 class="t" id="${id}-title" aria-label="${name}">${esc(bar)}</h2>`;
    const demo = demos[id];
    const desc = descriptions[id];
    const describedBy = desc ? ` aria-describedby="${desc.id}"` : "";
    const description = desc
      ? `<p class="sr" id="${desc.id}">${esc(desc.text)}</p>`
      : "";
    const entry = demoEntries.find((e) => e.id === id);
    const urls = entry
      ? ` data-js="/${entry.js}" data-css="/${entry.css}"`
      : "";
    const details = project ? about(project, tints) : "";
    // 018 R1: Pause and Replay sit in the bar after the title, as today (scripts/sheet-content.ts:442).
    const header = `<div class="bar">
        ${barIcon("grip")}${title}
        ${demo?.action ? `<template>${demo.action}</template>` : ""}
        <button type="button" class="home" aria-label="Send ${name} home">${barIcon("house")}</button>
        <button type="button" class="expand" aria-label="Expand ${name}" hidden>${barIcon("maximize")}${barIcon("restore")}</button>
      </div>`;
    return `<section class="sheet-win" data-win="${id}" tabindex="0" role="region" aria-labelledby="${id}-title" style="--x:${x}px;--y:${y}px;--w:${w}px;--h:${h}px">
      ${header}${details}
      <div class="demo-area"${app}><picture><source srcset="/stills/${id}-dark.jpg" media="(prefers-color-scheme: dark)"><img src="/stills/${id}.jpg" width="${w - 4}" height="${demoH}" loading="lazy" alt="${esc(alt)}"${describedBy}></picture>${description}${demo ? `<template${urls}>${demo.body}</template>` : ""}</div>
      ${demo ? `<div class="wfoot">${demo.footer}</div>` : ""}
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
