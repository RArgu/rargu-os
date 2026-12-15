import {
  existsSync,
  globSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { addressFrom, scan } from "../scripts/check-no-email.ts";
import { EMAIL_FILE } from "../scripts/email-parts.ts";
import { demoEntries } from "./demo-entries.ts";

function linkDemos(dir: string) {
  const file = join(dir, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const index = join(dir, "index.html");
  let html = readFileSync(index, "utf8");
  for (const { js, css } of demoEntries) {
    for (const [key, src] of Object.entries({ js, css })) {
      const attr = `data-${key}="/${src}"`;
      const asset = manifest[src]?.file;
      if (
        !html.includes(attr) ||
        !asset?.endsWith(`.${key}`) ||
        !existsSync(join(dir, asset))
      )
        throw new Error(`Missing demo entry: ${src}`);
      // 018 R3.c: Retry changes only the entry URL, not its static imports.
      if (key === "js") {
        const [dep] = jsImports(readFileSync(join(dir, asset), "utf8"));
        if (dep) throw new Error(`Demo entry ${asset} imports ${dep}`);
      }
      html = html.replace(attr, `data-${key}="/${asset}"`);
    }
  }
  writeFileSync(index, html);
  rmSync(file);
}

export function checkEmail(dir: string) {
  const file = process.env.DPOS_EMAIL ?? EMAIL_FILE;
  if (!existsSync(file)) return;
  const address = addressFrom(file);
  const needles = ["@", "&#64;", "&#x40;", "%40"].map((at) =>
    address.replace("@", at),
  );
  const hits = scan([dir], ...needles);
  if (hits.length) throw new Error(`email LEAK in ${hits.join(", ")}`);
}

// Go/no-go 2: follow static imports and re-exports, excluding dynamic import().
function jsImports(source: string) {
  const { statements } = ts.createSourceFile(
    "chunk.js",
    source,
    ts.ScriptTarget.Latest,
  );
  const imports: string[] = [];
  for (const node of statements) {
    if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node))
      continue;
    const spec = node.moduleSpecifier;
    if (spec && ts.isStringLiteral(spec)) imports.push(spec.text);
  }
  return imports;
}

export function checkSize(dir: string, page = "index.html") {
  const sheet = page === "index.html";
  const limit = sheet ? 27 : 45;
  const index = join(dir, page);
  const indexUrl = pathToFileURL(join(dir, "index.html"));
  const { window } = new JSDOM(readFileSync(index, "utf8"), {
    url: new URL(sheet ? "/" : page, "https://site.invalid/").href,
  });
  const doc = window.document;
  if (
    doc.querySelector('template[data-js^="/src/"], template[data-css^="/src/"]')
  )
    throw new Error("Demo URLs still point to source files");
  const inlineStyles = doc.querySelectorAll("style");
  const style = doc.createElement("style");
  doc.head.append(style);
  const cssImports = (source: string) => {
    style.textContent = source;
    return Array.from(style.sheet!.cssRules)
      .filter(
        (rule): rule is CSSImportRule => rule instanceof window.CSSImportRule,
      )
      .map((rule) => rule.href);
  };

  let total = 0;
  const seen = new Set<string>();
  function add(ref: string, base = doc.baseURI) {
    const url = new URL(ref, base);
    if (url.protocol === "data:") return;
    if (url.origin !== window.location.origin)
      throw new Error(`External asset: ${url.href}`);
    const file = fileURLToPath(new URL(`.${url.pathname}`, indexUrl));
    if (seen.has(file)) return;
    seen.add(file);
    const bytes = readFileSync(file);
    total += gzipSync(bytes, sheet ? undefined : { level: 9 }).length;
    const imports = file.endsWith(".css") ? cssImports : jsImports;
    for (const dep of imports(bytes.toString("utf8"))) add(dep, url.href);
  }

  for (const script of doc.querySelectorAll<HTMLScriptElement>(
    'script[type="module"]',
  )) {
    if (script.src) add(script.src);
    else for (const dep of jsImports(script.text)) add(dep);
  }
  for (const inline of inlineStyles) {
    for (const dep of cssImports(inline.textContent)) add(dep);
  }
  for (const link of doc.querySelectorAll<HTMLLinkElement>(
    'link[rel~="stylesheet"][href], link[rel~="modulepreload"][href]',
  )) {
    add(link.href);
  }
  // 018 R8: the browser audit also counts near demos fetched before input.
  const prefix = sheet ? "" : `${page}: `;
  console.log(
    `${prefix}Static JS and CSS: ${total} bytes gzip (limit ${limit} KiB)`,
  );
  if (total > limit * 1024)
    throw new Error(`${prefix}Initial JS and CSS exceed ${limit} KiB gzip`);
  return total;
}

function checkBot(dir: string) {
  const files = globSync("assets/bot-worker-*.js", { cwd: dir });
  if (files.length !== 1)
    throw new Error("Expected one CastleSiege bot Worker");
  const worker = readFileSync(join(dir, files[0]));
  const size = gzipSync(worker, { level: 9 }).length;
  console.log(`CastleSiege bot Worker: ${size} bytes gzip (limit 15 KiB)`);
  if (size > 15 * 1024)
    throw new Error("CastleSiege bot Worker exceeds 15 KiB gzip");
}

export function checkBuild(root: string, remove = rmSync) {
  const dir = resolve(root, "dist-site");
  try {
    if (existsSync(join(dir, "manifest.json"))) linkDemos(dir);
    checkEmail(dir);
    checkSize(dir);
    for (const page of globSync("apps/*/index.html", { cwd: dir }))
      checkSize(dir, page);
    if (existsSync(join(dir, "apps/castlesiege/index.html"))) checkBot(dir);
  } catch (error) {
    // R4: a separate preview must not serve rejected files.
    try {
      remove(dir, { recursive: true, force: true });
    } catch (cleanup) {
      throw new AggregateError(
        [error, cleanup],
        `${error}. Could not remove ${dir}: ${cleanup}`,
      );
    }
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  checkBuild(resolve(import.meta.dirname, ".."));
}
