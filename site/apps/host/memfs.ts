// Each page starts with just its resources and the guest folders.
import type { OS } from "./os";
import { baseOf, dirOf } from "../lib/open";

export const HOME = "/home/guest";
const MAX_PATH = 1024;
const MAX_NAME = 255;

function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return "/" + out.join("/");
}

function resolve(path: string) {
  if (path === "~" || path.startsWith("~/"))
    return normalize(HOME + path.slice(1));
  return normalize(path.startsWith("/") ? path : HOME + "/" + path);
}

const MESSAGES = {
  ENOENT: "No such file or directory",
  EEXIST: "File exists",
  EISDIR: "Is a directory",
  ENOTDIR: "Not a directory",
  EFBIG: "File too large",
  ENOSPC: "No space left on device",
  EINVAL: "Invalid argument",
};
type FsErrorCode = keyof typeof MESSAGES;

class FsError extends Error {
  constructor(
    readonly code: FsErrorCode,
    readonly path: string,
  ) {
    super(`${path}: ${MESSAGES[code]}`);
    this.name = "FsError";
  }
}
const MAX_FILE = 8 * 1024 * 1024;
const QUOTA = 50 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function memory(
  resources: Record<string, string>,
  download: (name: string, bytes: Uint8Array) => void,
) {
  const nodes = new Map<string, Uint8Array | null>();
  const bundled = new Set(Object.keys(resources));
  let used = 0;

  function addDir(p: string) {
    if (nodes.has(p)) return;
    nodes.set(p, null);
    if (p !== "/") addDir(dirOf(p));
  }
  for (const p of [HOME + "/Downloads", HOME + "/Imports", "/tmp"]) addDir(p);
  for (const [path, text] of Object.entries(resources)) {
    addDir(dirOf(path));
    nodes.set(path, encoder.encode(text));
  }

  function check(path: string) {
    const p = resolve(path);
    if (p.length > MAX_PATH || p.split("/").some((n) => n.length > MAX_NAME))
      throw new FsError("EINVAL", p);
    return p;
  }

  function need(p: string) {
    const data = nodes.get(p);
    if (data === undefined) throw new FsError("ENOENT", p);
    return data;
  }

  function checkWrite(p: string, size: number) {
    if (need(dirOf(p)) !== null) throw new FsError("ENOTDIR", dirOf(p));
    const old = nodes.get(p);
    if (old === null) throw new FsError("EISDIR", p);
    if (size > MAX_FILE) throw new FsError("EFBIG", p);
    const total = used + size - (bundled.has(p) ? 0 : (old?.length ?? 0));
    if (total > QUOTA) throw new FsError("ENOSPC", p);
    return total;
  }
  function write(p: string, bytes: Uint8Array) {
    used = checkWrite(p, bytes.length);
    bundled.delete(p);
    nodes.set(p, bytes);
  }
  const fs: OS["fs"] = {
    resolve,
    async readFile(path) {
      const p = check(path);
      const bytes = need(p);
      if (!bytes) throw new FsError("EISDIR", p);
      return bytes.slice();
    },
    async readText(path) {
      return decoder.decode(await fs.readFile(path));
    },
    async writeFile(path, data) {
      const p = check(path);
      const bytes =
        typeof data === "string" ? encoder.encode(data) : data.slice();
      write(p, bytes);
      if (isDocumentPath(p)) download(baseOf(p), bytes);
    },
    async stat(path) {
      const bytes = need(check(path));
      return { type: bytes ? "file" : "dir", size: bytes?.length ?? 0 };
    },
    async readdir(path) {
      const p = check(path);
      if (need(p) !== null) throw new FsError("ENOTDIR", p);
      const children = [...nodes.keys()]
        .filter((k) => k !== "/" && dirOf(k) === p)
        .sort();
      return Promise.all(
        children.map(async (k) => ({ name: baseOf(k), ...(await fs.stat(k)) })),
      );
    },
    async mkdir(path, opts) {
      const p = check(path);
      if (nodes.has(p)) {
        if (opts?.recursive && nodes.get(p) === null) return;
        throw new FsError("EEXIST", p);
      }
      if (opts?.recursive) await fs.mkdir(dirOf(p), opts);
      if (need(dirOf(p)) !== null) throw new FsError("ENOTDIR", dirOf(p));
      nodes.set(p, null);
    },
  };
  return {
    fs,
    async importFile(file: File) {
      const path = check(HOME + "/Imports/" + (baseOf(file.name) || "file"));
      checkWrite(path, file.size);
      write(path, new Uint8Array(await file.arrayBuffer()));
      return path;
    },
  };
}

/** Top-level folders of the old OS image (devpageos-final tag) plus /bin. */
const SYSTEM = [
  "/apps",
  "/bin",
  "/boot",
  "/dev",
  "/etc",
  "/proc",
  "/usr",
  "/var",
];
const NOT_DOCUMENTS = [...SYSTEM, "/tmp", `${HOME}/.config`];

/** R6: every path except ~/.config/, /tmp/ and system paths. `path` is absolute and normalized. */
export function isDocumentPath(path: string): boolean {
  return !NOT_DOCUMENTS.some((d) => path === d || path.startsWith(d + "/"));
}
