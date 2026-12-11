// Spec 016 R4 to R9: the InstaCAD recording's states, loading and unmount, on
// a DOM (jsdom) with the build's own demo-area HTML. jsdom plays no media:
// play, pause and load are stubs that fire the media events a browser
// fires. Playback in a real browser: tests/e2e/instacad.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INSTACAD, instacadArea } from "../../scripts/sheet-content.ts";
import { load, mount, show, unmount } from "../../src/sheet/demos/instacad.ts";

let el: HTMLElement;
let reduce: ((e: { matches: boolean }) => void) | null;
const calls: string[] = [];
let refuse = false;
/** a play() that settles later, as in a browser that is still loading */
let deferred = false;
let pending: { ok: () => void; no: (e: Error) => void } | null = null;

beforeEach(() => {
  reduce = null;
  calls.length = 0;
  refuse = false;
  deferred = false;
  pending = null;
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: (_: string, f: (e: { matches: boolean }) => void) =>
      (reduce = f),
    removeEventListener() {},
  }));
  const paused = new WeakMap<HTMLMediaElement, boolean>();
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(
    function (this: HTMLMediaElement) {
      return paused.get(this) ?? true;
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    calls.push("play");
    if (refuse) return Promise.reject(new Error("NotAllowedError"));
    paused.set(this, false);
    if (deferred)
      return new Promise<void>((ok, no) => {
        pending = {
          ok: () => {
            this.dispatchEvent(new Event("playing"));
            ok();
          },
          no,
        };
      });
    this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    calls.push("pause");
    if (paused.get(this) === false) {
      pending?.no(new Error("AbortError"));
      pending = null;
      paused.set(this, true);
      this.dispatchEvent(new Event("pause"));
    }
  });
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {
    calls.push("load");
  });
  const host = document.createElement("div");
  host.innerHTML = instacadArea(364);
  el = host.querySelector<HTMLElement>(".demo-area")!;
  document.body.append(host);
});
afterEach(() => {
  unmount();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const video = () => el.querySelector("video")!;
const button = () => el.querySelector<HTMLButtonElement>(".ic-run")!;
const press = () => button().click();
const status = () => el.querySelector(".ic-say")!.textContent;
const flush = () => new Promise((r) => setTimeout(r));

describe("016 R4, R5 the page before and after mount", () => {
  it("without JS: a state line, a hidden button, no source and no poster", () => {
    expect(el.querySelector(".ic-state")!.textContent).toBe(
      "The recording needs JavaScript.",
    );
    expect(button().hidden).toBe(true);
    const v = video();
    expect(v.muted || v.hasAttribute("muted")).toBe(true);
    expect(v.hasAttribute("playsinline")).toBe(true);
    expect(v.getAttribute("preload")).toBe("none");
    expect(v.hasAttribute("src") || v.hasAttribute("poster")).toBe(false);
    expect(v.querySelector("source")).toBeNull();
    expect(el.innerHTML).not.toMatch(/https?:\/\//);
  });
  it("mount shows Run, hides the state line and loads nothing", () => {
    mount(el);
    expect(button().hidden).toBe(false);
    expect(button().textContent).toBe("▶ Run the agent");
    expect(el.querySelector<HTMLElement>(".ic-state")!.hidden).toBe(true);
    expect(video().poster).toBe("");
    expect(video().querySelector("source")).toBeNull();
    expect(calls).toEqual([]);
  });
  it("load sets the poster once; Run adds MP4 then WebM", () => {
    mount(el);
    load();
    load();
    expect(video().getAttribute("poster")).toBe(INSTACAD.poster);
    show(true);
    press();
    const src = [...video().querySelectorAll("source")].map((s) => [
      s.type,
      s.getAttribute("src"),
    ]);
    expect(src).toEqual([
      ["video/mp4", INSTACAD.mp4],
      ["video/webm", INSTACAD.webm],
    ]);
  });
});

describe("016 R6 the button follows the state", () => {
  it("Run, Pause, Resume, ended, Run again", async () => {
    mount(el);
    show(true);
    press();
    expect(calls).toEqual(["load", "play"]);
    expect(button().textContent).toBe("❚❚ Pause");
    expect(status()).toBe("Playing");
    press();
    expect(button().textContent).toBe("▶ Resume");
    expect(status()).toBe("Paused");
    press();
    expect(button().textContent).toBe("❚❚ Pause");
    video().dispatchEvent(new Event("ended"));
    expect(button().textContent).toBe("↺ Run again");
    expect(status()).toBe("Recording ended");
    video().currentTime = 5;
    press();
    expect(video().currentTime).toBe(0);
    expect(button().textContent).toBe("❚❚ Pause");
    await flush();
  });
  it("a refused play() leaves it paused, not stuck on Pause", async () => {
    mount(el);
    show(true);
    refuse = true;
    press();
    await flush();
    expect(button().textContent).toBe("▶ Resume");
  });
  it("an error on the last source shows the message and Try again", () => {
    mount(el);
    show(true);
    press();
    const last = video().querySelector("source:last-of-type")!;
    last.dispatchEvent(new Event("error"));
    expect(el.querySelector(".ic-state")!.textContent).toBe(
      "The recording did not load.",
    );
    expect(button().textContent).toBe("↻ Try again");
    press();
    expect(video().querySelectorAll("source")).toHaveLength(2);
    expect(button().textContent).toBe("❚❚ Pause");
  });
});

describe("016 R7, R8 visibility and reduced motion", () => {
  it("leaving the view pauses it, coming back goes on", () => {
    mount(el);
    show(true);
    press();
    show(false);
    expect(video().paused).toBe(true);
    // a rule pause is not a visitor pause
    expect(button().textContent).toBe("❚❚ Pause");
    show(true);
    expect(video().paused).toBe(false);
  });
  it("a visitor's pause stays after the window comes back", () => {
    mount(el);
    show(true);
    press();
    press();
    show(false);
    show(true);
    expect(video().paused).toBe(true);
    expect(button().textContent).toBe("▶ Resume");
  });
  it("Run while out of view starts when the window is seen", () => {
    mount(el);
    show(false);
    press();
    expect(calls).not.toContain("play");
    show(true);
    expect(calls).toContain("play");
  });
  it("reduced motion turned on while playing pauses it", () => {
    mount(el);
    show(true);
    press();
    reduce!({ matches: true });
    expect(video().paused).toBe(true);
    expect(button().textContent).toBe("▶ Resume");
    show(false);
    show(true);
    expect(video().paused).toBe(true);
  });
});

describe("016 R9 unmount", () => {
  it("pauses, removes the sources and ignores later events", () => {
    mount(el);
    show(true);
    press();
    const v = video();
    unmount();
    expect(v.paused).toBe(true);
    expect(v.querySelector("source")).toBeNull();
    expect(v.hasAttribute("src")).toBe(false);
    expect(calls.at(-1)).toBe("load");
    const before = calls.length;
    v.dispatchEvent(new Event("ended"));
    show(true);
    button().click();
    expect(calls.length).toBe(before);
    expect(el.querySelector(".ic-say")).toBeNull();
  });
  it("a second mount while mounted is ignored", () => {
    mount(el);
    mount(el);
    expect(el.querySelectorAll(".ic-say")).toHaveLength(1);
  });
});

describe("016 (Codex #1, #2) errors and pending starts", () => {
  it("an error on the video itself shows Try again", () => {
    mount(el);
    show(true);
    press();
    video().dispatchEvent(new Event("error"));
    expect(button().textContent).toBe("↻ Try again");
  });
  it("an error on the first source alone changes nothing (the fallback)", () => {
    mount(el);
    show(true);
    press();
    video().querySelector("source")!.dispatchEvent(new Event("error"));
    expect(button().textContent).toBe("❚❚ Pause");
  });
  it("Playing is said only once the media plays", async () => {
    mount(el);
    show(true);
    refuse = true;
    press();
    expect(status()).toBe("");
    await flush();
    expect(status()).toBe("Paused");
  });
  it("a play() refused after unmount changes nothing; mount works again", async () => {
    mount(el);
    show(true);
    refuse = true;
    press();
    const label = button().textContent;
    unmount();
    await flush();
    expect(button().textContent).toBe(label);
    refuse = false;
    mount(el);
    show(true);
    press();
    expect(button().textContent).toBe("❚❚ Pause");
  });
});

describe("016 Codex impl review #1 to #3: starts that settle later", () => {
  it("leaving the view while it starts: it plays again when it comes back", async () => {
    deferred = true;
    mount(el);
    show(true);
    press();
    show(false);
    await flush();
    expect(button().textContent).toBe("❚❚ Pause");
    show(true);
    expect(calls.filter((c) => c === "play")).toHaveLength(2);
    pending!.ok();
    await flush();
    expect(video().paused).toBe(false);
    expect(button().textContent).toBe("❚❚ Pause");
    expect(status()).toBe("Playing");
  });
  it("reduced motion on while the rules hold it: it does not go on by itself", () => {
    mount(el);
    show(true);
    press();
    show(false);
    reduce!({ matches: true });
    show(true);
    expect(video().paused).toBe(true);
    expect(button().textContent).toBe("▶ Resume");
  });
  it("the status region says a rule pause and a load error", () => {
    mount(el);
    show(true);
    press();
    show(false);
    expect(status()).toBe("Paused");
    show(true);
    video().dispatchEvent(new Event("error"));
    expect(status()).toBe("The recording did not load.");
  });
});
