// RArgu OS app API. This file is the whole interface between a program
// and the OS. Apps import types only from here.

export interface DirEntry {
  name: string;
  type: "file" | "dir";
  size: number;
}

export interface Stat {
  type: "file" | "dir";
  size: number;
}

export interface Manifest {
  id: string;
  name: string;
  version?: string;
}

export interface OS {
  readonly pid: number;
  readonly argv: string[];
  readonly app: Manifest;
  readonly env: { DISPLAY: "sheet"; DISPLAY_POLICY: string };

  fs: {
    readFile(path: string): Promise<Uint8Array>;
    readText(path: string): Promise<string>;
    writeFile(path: string, data: Uint8Array | string): Promise<void>;
    readdir(path: string): Promise<DirEntry[]>;
    stat(path: string): Promise<Stat>;
    mkdir(path: string, opts?: { recursive?: boolean }): Promise<void>;
    resolve(path: string): string;
  };

  proc: {
    onSignal(cb: (sig: "terminate") => void | Promise<void>): void;
  };

  ui: {
    createWindow(opts: ChildOptions): ChildWindow;
    createWindow(opts: { title: string }): Window;
    leave(): void;
    alert(message: string, title?: string): Promise<void>;
    confirm(message: string, title?: string): Promise<boolean>;
    /** Buttons left to right; resolves with the index pressed. Esc or closing gives the last one. */
    choose(message: string, buttons: string[], title?: string): Promise<number>;
    prompt(
      message: string,
      defaultValue?: string,
      title?: string,
    ): Promise<string | null>;
    openFile(opts?: {
      filters?: string[];
      startDir?: string;
    }): Promise<string | null>;
    saveFile(opts?: {
      filters?: string[];
      startDir?: string;
      defaultName?: string;
    }): Promise<string | null>;
    notify(message: string): void;
  };

  bus: {
    subscribe(
      topic: "sys:theme",
      cb: (data: { name: string }) => void,
    ): () => void;
  };
  sys: {
    theme: { get(): string };
    openExternal(url: string): void;
  };

  log(level: "info" | "warn" | "error", ...args: unknown[]): void;
}

export interface ChildWindow {
  readonly root: HTMLElement;
  close(): void;
  onClose(cb: () => boolean | void): void;
}

export interface Window extends ChildWindow {
  /** Only a Save in the Close question leaves a Download on the sheet. */
  close(saved?: boolean): void;
  setTitle(t: string): void;
  setMenu(menu: MenuSpec): void;
  onResize(cb: (w: number, h: number) => void): void;
  onFocus(cb: (focused: boolean) => void): void;
}

export interface ChildOptions {
  modal: true;
  resizable?: boolean;
  title: string;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
}

export interface MenuSpec {
  items: MenuItem[];
}

export interface MenuItem {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  action?: () => void;
  children?: MenuItem[];
  separator?: boolean;
}
