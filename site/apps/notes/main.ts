// Writer: a plain text editor (Notes on the sheet).
import "./styles.css";
import type { OS } from "../host/os";
import { h } from "../ui/dom";
import { button } from "../ui/widgets";
import {
  appName,
  baseOf,
  dirOf,
  errorMessage,
  helpMenu,
  loadConfig,
  saveConfig,
  askToSave,
} from "../lib/open";

const MAX_BYTES = 1024 * 1024;
const FILTERS = [".md", ".txt", ".json", ".js", ".trk", ".log"];

interface Config {
  wrap: boolean;
  zoom: 1 | 2;
}

export default async function main(os: OS): Promise<void> {
  const config = await loadConfig<Config>(os, { wrap: true, zoom: 1 });

  let path: string | null = null;
  let saved = "";
  let forceClose = false;

  const win = os.ui.createWindow({ title: "Writer" });
  const area = h("textarea", {
    attrs: {
      spellcheck: "false",
      "aria-label": "Text",
      autocapitalize: "off",
      autocomplete: "off",
    },
    data: { tabs: "insert", appFocus: "" },
  });
  const status = { pos: h("span"), chars: h("span"), mod: h("span") };
  const statusBar = h(
    "div",
    { class: "statusbar" },
    status.pos,
    status.chars,
    status.mod,
  );

  // find / replace bar
  const findInput = h("input", {
    attrs: { type: "text", placeholder: "Find", "aria-label": "Find" },
  });
  const replaceInput = h("input", {
    attrs: {
      type: "text",
      placeholder: "Replace with",
      "aria-label": "Replace with",
    },
  });
  const replaceRow = [
    replaceInput,
    button("Replace", () => replaceOne(), { class: "small" }),
    button("All", () => replaceAll(), { class: "small" }),
  ];
  const findBar = h(
    "div",
    { class: "writer-find hidden" },
    findInput,
    button("Next", () => find(1), { class: "small" }),
    button("Prev", () => find(-1), { class: "small" }),
    ...replaceRow,
    button("×", () => closeFind(), { class: "small", tip: "Close" }),
  );

  win.root.append(h("div", { class: "app writer" }, area, findBar, statusBar));

  const modified = (): boolean => area.value !== saved;

  function refresh(): void {
    const before = area.value.slice(0, area.selectionStart);
    const line = before.split("\n").length;
    const col = before.length - before.lastIndexOf("\n");
    status.pos.textContent = `Ln ${line}, Col ${col}`;
    status.chars.textContent = `${area.value.length} chars`;
    status.mod.textContent = modified() ? "modified" : "";
    const name = path ? baseOf(path) : "untitled";
    const title = `${appName(os, "Writer")} - ${name}${modified() ? " *" : ""}`;
    if (title !== lastTitle) {
      lastTitle = title;
      win.setTitle(title);
    }
  }
  let lastTitle = "";

  function applyView(): void {
    area.classList.toggle("nowrap", !config.wrap);
    area.wrap = config.wrap ? "soft" : "off";
    area.style.setProperty("--writer-zoom", String(config.zoom));
    buildMenu();
  }

  async function confirmDiscard(): Promise<boolean> {
    if (!modified()) return true;
    return askToSave(os, "Save your changes first?", "Writer", save);
  }

  async function load(file: string): Promise<void> {
    try {
      const st = await os.fs.stat(file);
      if (st.type === "dir") throw new Error(`${file} is a folder`);
      if (st.size > MAX_BYTES)
        throw new Error("Writer opens files up to 1 MB.");
      const text = await os.fs.readText(file);
      path = os.fs.resolve(file);
      area.value = text;
      saved = text;
      area.setSelectionRange(0, 0);
      area.scrollTop = 0;
    } catch (err) {
      await os.ui.alert(
        `Could not open ${file}:\n${errorMessage(err)}`,
        "Writer",
      );
    }
    refresh();
  }

  async function write(file: string): Promise<boolean> {
    try {
      if (new TextEncoder().encode(area.value).length > MAX_BYTES) {
        throw new Error("Writer saves files up to 1 MB.");
      }
      await os.fs.writeFile(file, area.value);
      path = os.fs.resolve(file);
      saved = area.value;
      refresh();
      return true;
    } catch (err) {
      await os.ui.alert(
        `Could not save ${file}:\n${errorMessage(err)}`,
        "Writer",
      );
      return false;
    }
  }

  async function saveAs(): Promise<boolean> {
    const target = await os.ui.saveFile({
      filters: FILTERS,
      startDir: path ? dirOf(path) : "~/Documents",
      defaultName: path ? baseOf(path) : "untitled.txt",
    });
    return target ? write(target) : false;
  }

  async function save(): Promise<boolean> {
    if (!path) return saveAs();
    return write(path);
  }

  async function open(): Promise<void> {
    if (!(await confirmDiscard())) return;
    const file = await os.ui.openFile({
      filters: FILTERS,
      startDir: path ? dirOf(path) : "~/Documents",
    });
    if (file) await load(file);
  }

  async function newFile(): Promise<void> {
    if (!(await confirmDiscard())) return;
    path = null;
    area.value = "";
    saved = "";
    refresh();
  }

  // ----- find and replace -----

  function openFind(withReplace: boolean): void {
    findBar.classList.remove("hidden");
    for (const el of replaceRow) el.classList.toggle("hidden", !withReplace);
    const sel = area.value.slice(area.selectionStart, area.selectionEnd);
    if (sel && !sel.includes("\n")) findInput.value = sel;
    findInput.focus();
    findInput.select();
  }

  function closeFind(): void {
    findBar.classList.add("hidden");
    area.focus();
  }

  function find(dir: 1 | -1): boolean {
    const needle = findInput.value;
    if (!needle) return false;
    const hay = area.value.toLowerCase();
    const n = needle.toLowerCase();
    let at =
      dir > 0
        ? hay.indexOf(n, area.selectionEnd)
        : hay.lastIndexOf(n, area.selectionStart - 1);
    if (at < 0) at = dir > 0 ? hay.indexOf(n) : hay.lastIndexOf(n);
    if (at < 0) {
      os.ui.notify(`"${needle}" not found`);
      return false;
    }
    area.focus();
    area.setSelectionRange(at, at + needle.length);
    refresh();
    return true;
  }

  function insert(text: string): void {
    area.focus();
    // execCommand keeps the native undo stack; fall back to setRangeText
    if (!document.execCommand("insertText", false, text)) {
      area.setRangeText(text, area.selectionStart, area.selectionEnd, "end");
    }
    refresh();
  }

  function replaceOne(): void {
    const needle = findInput.value;
    const sel = area.value.slice(area.selectionStart, area.selectionEnd);
    if (needle && sel.toLowerCase() === needle.toLowerCase())
      insert(replaceInput.value);
    find(1);
  }

  function replaceAll(): void {
    const needle = findInput.value;
    if (!needle) return;
    const re = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const count = area.value.match(re)?.length ?? 0;
    if (count === 0) return void os.ui.notify(`"${needle}" not found`);
    area.select();
    insert(area.value.replace(re, () => replaceInput.value));
    os.ui.notify(`Replaced ${count} occurrence${count === 1 ? "" : "s"}`);
  }

  async function paste(): Promise<void> {
    try {
      insert(await navigator.clipboard.readText());
    } catch {
      os.ui.notify(
        "Paste with Ctrl+V: the browser did not allow clipboard access.",
      );
    }
  }

  // ----- menu -----

  function buildMenu(): void {
    const edit = (cmd: string) => () => {
      area.focus();
      document.execCommand(cmd);
      refresh();
    };
    win.setMenu({
      items: [
        {
          label: "File",
          children: [
            { label: "New", action: () => void newFile() },
            { label: "Open…", shortcut: "Ctrl+O", action: () => void open() },
            {
              label: "Save",
              shortcut: "Ctrl+S",
              action: () => void save(),
            },
            { label: "Save As…", action: () => void saveAs() },
            { label: "", separator: true },
            { label: "Close", action: () => win.close() },
          ],
        },
        {
          label: "Edit",
          children: [
            {
              label: "Undo",
              shortcut: "Ctrl+Z",
              action: edit("undo"),
            },
            {
              label: "Redo",
              shortcut: "Ctrl+Y",
              action: edit("redo"),
            },
            { label: "", separator: true },
            {
              label: "Cut",
              shortcut: "Ctrl+X",
              action: edit("cut"),
            },
            { label: "Copy", shortcut: "Ctrl+C", action: edit("copy") },
            {
              label: "Paste",
              shortcut: "Ctrl+V",
              action: () => void paste(),
            },
            { label: "", separator: true },
            {
              label: "Find…",
              shortcut: "Ctrl+F",
              action: () => openFind(false),
            },
            {
              label: "Replace…",
              shortcut: "Ctrl+H",
              action: () => openFind(true),
            },
            {
              label: "Select All",
              shortcut: "Ctrl+A",
              action: () => area.select(),
            },
          ],
        },
        {
          label: "View",
          children: [
            {
              label: "Word wrap",
              checked: config.wrap,
              action: () => {
                config.wrap = !config.wrap;
                applyView();
                void saveConfig(os, config);
              },
            },
            {
              label: "Font size",
              children: ([1, 2] as const).map((z) => ({
                label: `${z}x`,
                checked: config.zoom === z,
                action: () => {
                  config.zoom = z;
                  applyView();
                  void saveConfig(os, config);
                },
              })),
            },
          ],
        },
        helpMenu(os),
      ],
    });
  }

  // ----- events -----

  area.addEventListener("keydown", (ev) => {
    if (ev.key === "Tab" && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
      ev.preventDefault();
      insert("  ");
    } else if (ev.key === "Escape" && !ev.isComposing) {
      ev.preventDefault();
      if (!findBar.classList.contains("hidden")) closeFind();
      else os.ui.leave();
    }
  });

  for (const type of ["input", "keyup", "click", "select"] as const) {
    area.addEventListener(type, refresh);
  }
  findBar.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      find(ev.shiftKey ? -1 : 1);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      closeFind();
    }
  });
  win.onClose(() => {
    if (forceClose || !modified()) return true;
    void askToSave(
      os,
      "Save your changes before closing?",
      "Writer",
      save,
    ).then((go) => {
      if (go) {
        forceClose = true;
        // Only Save clears the dirty mark. Don't save leaves it set.
        win.close(!modified());
      }
    });
    return false;
  });
  win.onFocus((focused) => {
    if (focused && !win.root.contains(document.activeElement)) area.focus();
  });
  os.proc.onSignal(() => {
    forceClose = true;
  });

  applyView();
  refresh();
  area.focus();
}
