import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { URL as NodeURL } from "node:url";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkBuild, checkSize } from "../../../site/checks";
import { childWindow, dialogs } from "../../../site/apps/host/dialogs";
import { files, pickFile } from "../../../site/apps/host/files";
import { memory, isDocumentPath } from "../../../site/apps/host/memfs";
import { start } from "../../../site/apps/host/page";
import { matchShortcut } from "../../../site/apps/host/shortcuts";
import type { MenuItem, OS } from "../../../site/apps/host/os";
import { icon } from "../../../site/apps/ui/icons";
import { closeMenus, popupMenu } from "../../../site/apps/ui/menu";

afterEach(() => {
  closeMenus();
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
  delete document.documentElement.dataset.state;
  delete document.documentElement.dataset.error;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("host-fs.test.ts — document-path rule (R6)", () => {
  it.each([
    ["/home/guest/Downloads/n.txt", true],
    ["/home/guest/Imports/p.png", true],
    ["/home/guest/.configs/x.json", true],
    ["/tmpfile", true],
    ["/etcetera/x", true],
    ["/home/guest/.config/x.json", false],
    ["/tmp/a/b", false],
    ["/etc/desktop/wallpaper.png", false],
    ["/usr/share/x", false],
    ["/apps/paint/manifest.json", false],
    ["/bin/x", false],
    ["/boot/kernel", false],
    ["/var/log/x", false],
    ["/proc/1", false],
    ["/dev/null", false],
  ] as const)("%s → %s", (p, want) => expect(isDocumentPath(p)).toBe(want));

  it("keeps the old fs semantics: ~ and relative paths, errors, readdir order", async () => {
    const download = vi.fn();
    const { fs } = memory({ "/etc/themes/night.json": "{}" }, download);
    expect(fs.resolve("~/a/../b")).toBe("/home/guest/b");
    expect(fs.resolve("c")).toBe("/home/guest/c");
    await expect(fs.readText("/etc")).rejects.toMatchObject({ code: "EISDIR" });
    await expect(fs.readText("/nope")).rejects.toMatchObject({
      code: "ENOENT",
    });
    await expect(fs.mkdir("/tmp/a/b")).rejects.toMatchObject({
      code: "ENOENT",
    });
    await fs.mkdir("/tmp/a/b", { recursive: true });
    await expect(fs.mkdir("/tmp/a")).rejects.toMatchObject({ code: "EEXIST" });
    await fs.writeFile("/tmp/a/b/z", "z");
    await fs.writeFile("/tmp/a/b/a", "é");
    expect(await fs.readdir("/tmp/a/b")).toEqual([
      { name: "a", type: "file", size: 2 },
      { name: "z", type: "file", size: 1 },
    ]);
    await expect(fs.writeFile("/tmp/a/b/z/f", "")).rejects.toMatchObject({
      code: "ENOTDIR",
    });
    await expect(fs.writeFile("x".repeat(256), "")).rejects.toMatchObject({
      code: "EINVAL",
    });
    expect(download).not.toHaveBeenCalled();
  });
  it("does not download config, /tmp or system writes and a fresh page loses them", async () => {
    const download = vi.fn();
    const { fs } = memory({}, download);
    await fs.mkdir("~/.config", { recursive: true });
    await fs.writeFile("~/Downloads/../.config/writer.json", "wrap");
    await fs.writeFile("/tmp/t", "test");
    await fs.mkdir("/etc");
    await fs.writeFile("/etc/test", "test");
    await expect(fs.writeFile("~/Nope/a.txt", "x")).rejects.toThrow(
      "No such file",
    );
    expect(download).not.toHaveBeenCalled();
    expect(await fs.readText("~/.config/writer.json")).toBe("wrap");
    await expect(
      memory({}, download).fs.stat("~/.config/writer.json"),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("downloads each concurrent write's own result", async () => {
    const download = vi.fn();
    const { fs } = memory({}, download);
    const data = new Uint8Array([1]);
    await Promise.all([
      fs.writeFile("~/Downloads/n", data),
      fs.writeFile("~/Downloads/n", "B"),
    ]);
    data[0] = 2;
    // Spread: TextEncoder gives a Uint8Array of Node's realm, not jsdom's.
    expect(download.mock.calls.map(([n, b]) => [n, ...b])).toEqual([
      ["n", 1],
      ["n", 66],
    ]);
    expect(await fs.readText("Downloads/n")).toBe("B");
  });
  it("a write over the quota throws ENOSPC and downloads nothing", async () => {
    const download = vi.fn();
    const { fs } = memory({}, download);
    const bytes = new Uint8Array(8 << 20);
    for (let i = 0; i < 6; i++) await fs.writeFile("/tmp/" + i, bytes);
    await fs.writeFile("~/a", "old");
    await expect(fs.writeFile("~/a", bytes)).rejects.toMatchObject({
      code: "ENOSPC",
    });
    expect(download).toHaveBeenCalledTimes(1);
    expect(await fs.readText("~/a")).toBe("old");
  });
});

it("host-fs.test.ts — treats no user activation as blocked and still offers the bytes", async () => {
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  const blobs: Blob[] = [];
  vi.stubGlobal("URL", {
    createObjectURL(blob: Blob) {
      blobs.push(blob);
      return "blob:note" + blobs.length;
    },
    revokeObjectURL: vi.fn(),
  });
  const activation = { isActive: false };
  vi.stubGlobal("navigator", { userActivation: activation });
  const { fs } = files(document.body, dialogs("Notes"), {});
  await fs.writeFile("~/Downloads/draft.txt", "before");
  expect(click).not.toHaveBeenCalled();
  const link = document.querySelector("a")!;
  expect(link.textContent).toBe("Download draft.txt");
  expect(link.download).toBe("draft.txt");
  expect(link.href).toBe("blob:note1");
  expect(await blobs[0].text()).toBe("before");
  activation.isActive = true;
  await fs.writeFile("~/Downloads/draft.txt", "after");
  expect(click).toHaveBeenCalledOnce();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:note1");
  expect(link.isConnected).toBe(false);
  expect(document.querySelector("a")!.href).toBe("blob:note2");
  expect(await blobs[1].text()).toBe("after");
});

describe("host-fs.test.ts — openFile and saveFile (R6)", () => {
  const input = () =>
    document.querySelector<HTMLInputElement>("input[type=file]")!;
  const choose = (file: File) => {
    Object.defineProperty(input(), "files", { value: [file] });
    input().dispatchEvent(new Event("change"));
  };
  beforeEach(() => {
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
  });
  it("saveFile returns ~/Downloads/<name>, cancel → null", async () => {
    const prompt = vi.fn<OS["ui"]["prompt"]>();
    const { ui } = files(document.body, { prompt, alert: vi.fn() }, {});
    prompt.mockResolvedValueOnce("dir/../x.md");
    expect(await ui.saveFile({ defaultName: "untitled.txt" })).toBe(
      "/home/guest/Downloads/x.md",
    );
    expect(prompt).toHaveBeenCalledWith(
      "File name:",
      "untitled.txt",
      "Save As",
    );
    prompt.mockResolvedValueOnce("song");
    expect(await ui.saveFile({ filters: [".trk"] })).toBe(
      "/home/guest/Downloads/song.trk",
    );
    for (const value of [null, "..", "  ", "."]) {
      prompt.mockResolvedValueOnce(value);
      expect(await ui.saveFile()).toBeNull();
    }
  });
  it("openFile copies the chosen file to ~/Imports/<name> without a download", async () => {
    const alert = vi.fn();
    const { ui, fs } = files(document.body, { prompt: vi.fn(), alert }, {});
    const picked = ui.openFile({ filters: [".png", ".gif"] });
    expect(input().click).toHaveBeenCalledTimes(1);
    expect(input().accept).toBe(".png,.gif");
    choose(new File([new Uint8Array([0, 255])], "p.png"));
    expect(await picked).toBe("/home/guest/Imports/p.png");
    expect([...(await fs.readFile("~/Imports/p.png"))]).toEqual([0, 255]);
    expect(alert).not.toHaveBeenCalled();
    expect(document.querySelector(".host-dl")).toBeNull();
    expect(input()).toBeNull();
  });
  it("openFile refuses an oversized file without reading it: error + null", async () => {
    const alert = vi.fn();
    const { ui, fs } = files(document.body, { prompt: vi.fn(), alert }, {});
    const picked = ui.openFile();
    const file = new File(["x"], "big.txt");
    Object.defineProperty(file, "size", { value: (8 << 20) + 1 });
    const read = vi.spyOn(file, "arrayBuffer");
    choose(file);
    expect(await picked).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      "/home/guest/Imports/big.txt: File too large",
    );
    await expect(fs.stat("~/Imports/big.txt")).rejects.toMatchObject({
      code: "ENOENT",
    });
  });
  it("cancel and change both firing settle once", async () => {
    const p = pickFile([]);
    const picker = input();
    picker.dispatchEvent(new Event("cancel"));
    picker.dispatchEvent(new Event("change"));
    expect(await p).toBeNull();
    expect(input()).toBeNull();
  });
  it("focus before a late change → the file, no change → null after the grace time", async () => {
    vi.useFakeTimers();
    const first = pickFile([]);
    window.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(500);
    const file = new File(["x"], "a");
    choose(file);
    expect(await first).toBe(file);
    const next = pickFile([]);
    window.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(1000);
    expect(await next).toBeNull();
    expect(input()).toBeNull();
  });
});

// jsdom lacks the two native dialog methods. Playwright checks modality and real Escape.
describe("host-dialogs.test.ts — 002 R3, R4", () => {
  const ui = dialogs("Fixture");
  const top = () =>
    [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1)!;
  const cancel = () =>
    top().dispatchEvent(new Event("cancel", { cancelable: true }));
  beforeEach(() => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = true;
          this.querySelector("button")!.focus();
        },
      },
      close: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = false;
        },
      },
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });
  it("R4.a choose('?', ['A','B','C']) resolves 2 on Esc, prompt null, confirm false, alert resolves", async () => {
    const own = document.body.appendChild(document.createElement("button"));
    own.focus();
    const choice = ui.choose("?", ["A", "B", "C"]);
    expect(top().contains(document.activeElement)).toBe(true);
    cancel();
    expect(await choice).toBe(2);
    const name = ui.prompt("Name?", "x");
    expect(top().querySelector("input")!.value).toBe("x");
    cancel();
    expect(await name).toBeNull();
    const confirm = ui.confirm("Sure?");
    cancel();
    expect(await confirm).toBe(false);
    const alert = ui.alert("Hi");
    cancel();
    await expect(alert).resolves.toBeUndefined();
    expect(document.activeElement).toBe(own);
    expect(top()).toBeUndefined();
  });
  it("buttons and Enter give their values and the title defaults to the app name", async () => {
    const choice = ui.choose("?", ["A", "B", "C"]);
    expect(top().querySelector(".host-panel-title")!.textContent).toBe(
      "Fixture",
    );
    top().querySelectorAll<HTMLButtonElement>("button.btn")[1].click();
    expect(await choice).toBe(1);
    const p = ui.prompt("Tempo", "120", "BPM");
    const field = top().querySelector("input")!;
    expect(field).toBe(document.activeElement);
    field.value = "140";
    key("Enter");
    expect(await p).toBe("140");
  });
  it("R3 opens with its size and minimum size, keeps an onClose veto and returns focus", async () => {
    const own = document.body.appendChild(document.createElement("button"));
    own.focus();
    const child = childWindow({
      title: "New Picture",
      modal: true,
      width: 190,
      height: 132,
      minWidth: 160,
      minHeight: 100,
    });
    const { style } = child.root;
    expect([
      style.width,
      style.height,
      style.minWidth,
      style.minHeight,
    ]).toEqual(["190px", "132px", "160px", "100px"]);
    expect(top().contains(child.root)).toBe(true);
    const first = child.root.appendChild(document.createElement("button"));
    await Promise.resolve();
    expect(document.activeElement).toBe(first);
    const close = vi.fn().mockReturnValueOnce(false);
    child.onClose(close);
    cancel();
    expect(child.root.isConnected).toBe(true);
    top().querySelector("button")!.click();
    child.close();
    expect(close).toHaveBeenCalledTimes(2);
    expect(child.root.isConnected).toBe(false);
    expect(document.activeElement).toBe(own);
  });
  it("two panels stack: the top one is the overlay, closing it gives focus to the one below", async () => {
    const child = childWindow({ title: "New Game", modal: true });
    const level = child.root.appendChild(document.createElement("button"));
    level.focus();
    const p = ui.confirm("Discard?");
    const ok = top().querySelector<HTMLButtonElement>("button.btn")!;
    popupMenu([{ label: "Level", children: [{ label: "Hard" }] }], ok);
    key("ArrowDown");
    key("ArrowRight");
    expect(top().querySelectorAll(".menu")).toHaveLength(2);
    expect(key("Escape").defaultPrevented).toBe(true);
    expect(top().querySelectorAll(".menu")).toHaveLength(1);
    expect(key("Escape").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(ok);
    cancel();
    expect(await p).toBe(false);
    expect(document.activeElement).toBe(level);
    const action = vi.fn();
    popupMenu([{ label: "Hard", action }], level);
    expect(top().querySelector(".menu")).not.toBeNull();
    key("ArrowDown");
    key("Enter");
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(level);
    child.close();
  });
});

function key(key: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  document.activeElement!.dispatchEvent(e);
  return e;
}
describe("host-shortcuts.test.ts — matchShortcut", () => {
  function press(
    item: MenuItem,
    keyName: string,
    init: KeyboardEventInit,
    tag = "textarea",
  ) {
    const el = document.body.appendChild(document.createElement(tag));
    el.focus();
    let result: MenuItem | null | undefined;
    el.addEventListener("keydown", (e) => (result = matchShortcut([item], e)));
    key(keyName, init);
    return result;
  }
  it("skips a disabled submenu with its children and runs other shortcuts with ⌘ for Ctrl", () => {
    const inner = { label: "Save", shortcut: "Ctrl+S", action: vi.fn() };
    const branch = { label: "File", disabled: true, children: [inner] };
    expect(press(branch, "s", { ctrlKey: true })).toBeNull();
    branch.disabled = false;
    expect(press(branch, "s", { metaKey: true })).toBe(inner);
    expect(press(branch, "s", {})).toBeNull();
  });
  it("leaves native editing keys, shifted ones too, to text fields", () => {
    for (const k of "cxvzya")
      for (const shiftKey of [true, false]) {
        const item = {
          label: k,
          shortcut: (shiftKey ? "Ctrl+Shift+" : "Ctrl+") + k,
          action: vi.fn(),
        };
        const init = { ctrlKey: true, shiftKey };
        expect(press(item, k, init)).toBeNull();
        expect(press(item, k, init, "input")).toBeNull();
        expect(press(item, k, init, "button")).toBe(item);
      }
  });
});

it("menu-placement.test.ts — a moved, zoomed root: under its header in root px, clamps inside the root", () => {
  const area = document.body.appendChild(document.createElement("main"));
  const header = area.appendChild(document.createElement("button"));
  Object.defineProperties(area, {
    clientWidth: { value: 360 },
    clientHeight: { value: 200 },
  });
  vi.spyOn(area, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 70, 180, 100),
  );
  vi.spyOn(header, "getBoundingClientRect").mockReturnValue(
    new DOMRect(105, 70, 25, 12),
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(60);
  const items = [{ label: "New" }];
  const style = () => area.querySelector<HTMLElement>(".menu")!.style;
  popupMenu(items, header);
  expect([style().left, style().top]).toEqual(["10px", "24px"]);
  closeMenus();
  popupMenu(items, { x: 275, y: 165 });
  expect([style().left, style().top]).toEqual(["260px", "140px"]);
});

it("019 R14 icons use the live text color only for black glyphs", () => {
  const glyph = icon("tool-line");
  expect(glyph.style.maskImage).toContain("tool-line");
  expect(glyph.style.backgroundColor).toBe("var(--text)");
  const colored = icon("tool-pencil");
  expect(colored.style.backgroundImage).toContain("tool-pencil");
  expect(colored.style.maskImage).toBe("");
});

describe("host-window.test.ts — main window", () => {
  const app = { id: "writer", name: "Writer" };
  let dark: EventTarget & { matches: boolean };
  beforeEach(() => {
    dark = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", (query: string) =>
      query.includes("color-scheme")
        ? dark
        : Object.assign(new EventTarget(), { matches: true }),
    );
  });
  it("R2.a root, setTitle, onFocus and onResize use the page and client size", async () => {
    let resize!: ResizeObserverCallback;
    const observe = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: ResizeObserverCallback) {
          resize = cb;
        }
        observe = observe;
        disconnect() {}
      },
    );
    const sizes = vi.fn(),
      focus = vi.fn(),
      heard = vi.fn(),
      action = vi.fn(),
      veto = vi.fn(() => false);
    let os!: OS;
    await start(app, 420, 327, async (host) => {
      os = host;
      const win = host.ui.createWindow({ title: "Writer" });
      win.setTitle("New title");
      win.onResize(sizes);
      win.onFocus(focus);
      win.setMenu({ items: [{ label: "Save", shortcut: "Ctrl+S", action }] });
      win.onClose(veto);
      win.close();
      host.bus.subscribe("sys:theme", heard);
    });
    expect(document.documentElement.dataset.state).toBe("ready");
    expect(document.title).toBe("New title");
    expect(os.env).toEqual({ DISPLAY: "sheet", DISPLAY_POLICY: "desktop" });
    const root = document.querySelector("main > .host-root:not(.host-bar)")!;
    expect(root).not.toBeNull();
    expect(observe).toHaveBeenCalledWith(root);
    resize(
      [{ contentRect: new DOMRect(0, 0, 420, 300) } as ResizeObserverEntry],
      {} as ResizeObserver,
    );
    expect(sizes).toHaveBeenCalledWith(420, 300);
    expect(veto).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
    expect(focus.mock.calls).toEqual([[false], [true]]);
    const input = root.appendChild(document.createElement("textarea"));
    input.focus();
    input.addEventListener("keydown", (e) => e.preventDefault(), {
      once: true,
    });
    key("s", { ctrlKey: true });
    expect(action).not.toHaveBeenCalled();
    expect(key("s", { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(action).toHaveBeenCalledOnce();
    expect(os.sys.theme.get()).toBe("default");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    dark.matches = true;
    dark.dispatchEvent(new Event("change"));
    expect(heard.mock.calls).toEqual([[{ name: "night" }]]);
    expect(os.sys.theme.get()).toBe("night");
    expect(
      JSON.parse(await os.fs.readText("/etc/themes/night.json")).name,
    ).toBe("night");
  });
  it("019 R4 a failed main reports the error and runs onSignal once", async () => {
    const ended = vi.fn();
    await start(app, 420, 327, async (os) => {
      os.proc.onSignal(ended);
      throw new Error("broken main");
    });
    expect(ended.mock.calls).toEqual([["terminate"]]);
    expect(document.documentElement.dataset.state).toBe("failed");
    expect(document.documentElement.dataset.error).toBe("broken main");
    expect(document.querySelector("[role=alert]")!.textContent).toContain(
      "broken main",
    );
  });
});

// checks.test.ts — counts each initial file once, including static imports and preloads.
it("019 R15 checks 45 KiB per app, independent of the sheet and lazy imports", () => {
  vi.stubGlobal("URL", NodeURL);
  vi.stubEnv(
    "DPOS_EMAIL",
    resolve(import.meta.dirname, "../../fixtures/sheet-content/email.json"),
  );
  const root = mkdtempSync(join(tmpdir(), "app size "));
  const dir = join(root, "dist-site");
  const app = join(dir, "apps", "notes");
  try {
    mkdirSync(app, { recursive: true });
    writeFileSync(
      join(dir, "index.html"),
      '<script src="/shared.js" type="module"></script>',
    );
    writeFileSync(
      join(app, "index.html"),
      '<script src="./entry.js" type="module"></script><link rel="modulepreload" href="/shared.js"><link rel="stylesheet" href="./app.css">',
    );
    const data = Array.from({ length: 7500 }, (_, i) => i).join(",");
    const shared = "export default [" + data + "]";
    const entry = 'import "/shared.js"; import("./lazy.js"); ' + shared;
    const style = '@import "./extra.css";';
    writeFileSync(join(dir, "shared.js"), shared);
    writeFileSync(join(app, "entry.js"), entry);
    writeFileSync(join(app, "app.css"), style);
    writeFileSync(join(app, "extra.css"), "");
    const bytes = [entry, shared, style, ""].reduce(
      (sum, s) => sum + gzipSync(s, { level: 9 }).length,
      0,
    );
    expect(bytes).toBeGreaterThan(27 * 1024);
    expect(checkSize(dir, "apps/notes/index.html")).toBe(bytes);
    checkBuild(root);
    writeFileSync(join(app, "extra.css"), "/*" + data + "*/");
    expect(() => checkBuild(root)).toThrow(/notes.*45 KiB/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
