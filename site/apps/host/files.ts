import type { OS } from "./os";
import { h } from "../ui/dom";
import { baseOf, errorMessage, extOf } from "../lib/open";
import { HOME, memory } from "./memfs";

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".wav": "audio/wav",
  ".md": "text/markdown",
  ".txt": "text/plain",
  ".log": "text/plain",
  ".js": "text/javascript",
  ".json": "application/json",
};

function showDownload(area: HTMLElement, name: string, bytes: Uint8Array) {
  const type = TYPES[extOf(name)] ?? "application/octet-stream";
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const link = h("a", {
    text: "Download " + name,
    attrs: { href: url, download: name },
  });
  const dismiss = h("button", {
    class: "host-panel-x",
    text: "×",
    attrs: { type: "button", "aria-label": "Dismiss download" },
  });
  const bar = h("div", { class: "host-dl" }, link, dismiss);
  function remove() {
    if (!bar.isConnected) return;
    bar.remove();
    URL.revokeObjectURL(url);
  }
  dismiss.addEventListener("click", remove);

  area.append(bar);
  if (!("userActivation" in navigator) || navigator.userActivation.isActive)
    link.click();
  return remove;
}

/** How long the picker waits for `change` after the window gets focus back. */
const PICK_GRACE_MS = 1000;
export function pickFile(filters: string[]): Promise<File | null> {
  return new Promise((resolve) => {
    const input = h("input", { attrs: { type: "file" } });
    if (filters.length) input.accept = filters.join(",");
    input.style.display = "none";
    let timer = 0;
    let settled = false;
    const chosen = (): File | null => input.files?.[0] ?? null;
    const done = (file: File | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      input.remove();
      resolve(file);
    };
    const onFocus = (): void => {
      clearTimeout(timer);
      timer = window.setTimeout(() => done(chosen()), PICK_GRACE_MS);
    };
    input.addEventListener("change", () => done(chosen()));
    input.addEventListener("cancel", () => done(chosen()));
    window.addEventListener("focus", onFocus);
    document.body.append(input);
    input.click();
  });
}

type FileUI = Pick<OS["ui"], "openFile" | "saveFile">;
export function files(
  area: HTMLElement,
  dialogs: Pick<OS["ui"], "prompt" | "alert">,
  resources: Record<string, string>,
) {
  let dismiss: (() => void) | undefined;
  let saved: { name: string; bytes: Uint8Array } | undefined;
  const { fs, importFile } = memory(resources, (name, bytes) => {
    saved = { name, bytes };
    dismiss?.();
    dismiss = showDownload(area, name, bytes);
  });
  const ui: FileUI = {
    async openFile(opts) {
      const file = await pickFile(opts?.filters ?? []);
      if (!file) return null;
      try {
        return await importFile(file);
      } catch (err) {
        await dialogs.alert(errorMessage(err));
        return null;
      }
    },
    async saveFile(opts) {
      const answer = await dialogs.prompt(
        "File name:",
        opts?.defaultName ?? "untitled",
        "Save As",
      );
      let name = baseOf((answer ?? "").trim());
      if (!name || name === "." || name === "..") return null;
      const filters = opts?.filters ?? [];
      if (filters.length === 1 && extOf(name) === "") name += filters[0];
      return `${HOME}/Downloads/${name}`;
    },
  };
  return { fs, ui, lastSave: () => saved };
}
