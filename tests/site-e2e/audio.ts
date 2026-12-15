import type { FrameLocator, Page } from "@playwright/test";
import { test } from "../e2e/helpers";

// quick-tools-music.spec.ts R6.a analyser and rejected resume. No app test hooks.
interface AudioReading {
  contexts: number;
  state?: AudioContextState;
  time: number;
  suspendedAt: number;
  resumes: number;
  notes: number;
  frames: number;
  intervals: number;
  peak: number;
  row: number;
}
declare global {
  interface Window {
    readMusic(): AudioReading;
    releaseResume(): Promise<void>;
  }
}

export async function audioProbe(
  page: Page,
  first: "normal" | "reject" | "suspended" | "held" = "normal",
) {
  await page.addInitScript((first) => {
    const made: AudioContext[] = [];
    let resumes = 0,
      notes = 0,
      suspendedAt = 0;
    let tap: AnalyserNode | undefined;
    const frames = new Set<number>(),
      intervals = new Set<number>();
    const request = window.requestAnimationFrame.bind(window),
      cancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => {
      const id = request((time) => {
        frames.delete(id);
        fn(time);
      });
      frames.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      frames.delete(id);
      cancel(id);
    };
    const interval = window.setInterval.bind(window),
      clear = window.clearInterval.bind(window);
    window.setInterval = ((
      fn: TimerHandler,
      ms?: number,
      ...args: unknown[]
    ) => {
      const id = interval(fn, ms, ...args);
      intervals.add(id);
      return id;
    }) as typeof window.setInterval;
    window.clearInterval = (id) => {
      if (typeof id === "number") intervals.delete(id);
      clear(id);
    };
    let hold = first !== "normal";
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (
      this: AudioNode,
      ...args: unknown[]
    ) {
      const ctx = made[0];
      if (ctx && args[0] === ctx.destination) {
        tap = ctx.createAnalyser();
        tap.fftSize = 2048;
        Reflect.apply(connect, this, [tap]);
      }
      return Reflect.apply(connect, this, args);
    } as typeof connect;
    window.AudioContext = class extends AudioContext {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        made.push(this);
        this.addEventListener("statechange", () => {
          if (this.state === "suspended") suspendedAt = Date.now();
        });
        if (hold) void super.suspend();
      }
      get state() {
        return hold ? ("suspended" as const) : super.state;
      }
      async resume() {
        if (++resumes === 1) {
          if (first === "reject")
            throw new DOMException("refused", "NotAllowedError");
          if (first === "suspended") return;
          if (first === "held")
            return new Promise<void>((resolve, reject) => {
              window.releaseResume = () => {
                hold = false;
                return super.resume().then(resolve, reject);
              };
            });
        }
        hold = false;
        await super.resume();
      }
      createOscillator() {
        notes++;
        return super.createOscillator();
      }
      createBufferSource() {
        notes++;
        return super.createBufferSource();
      }
    };
    window.readMusic = () => {
      const ctx = made[0];
      const buf = new Float32Array(2048);
      tap?.getFloatTimeDomainData(buf);
      return {
        contexts: made.length,
        state: ctx?.state,
        time: ctx?.currentTime ?? 0,
        suspendedAt,
        resumes,
        notes,
        frames: frames.size,
        intervals: intervals.size,
        peak: buf.reduce((n, v) => Math.max(n, Math.abs(v)), 0),
        row: Number(
          document.querySelector<HTMLElement>(".trk-row.play")?.dataset.r ?? -1,
        ),
      };
    };
  }, first);
}

export const hasAudio = (page: Page) =>
  page.evaluate(() => "AudioContext" in window);

// Playwright's WebKit for Windows has no Web Audio. Real Safari needs a check by hand.
export async function needsAudio(page: Page) {
  test.skip(!(await hasAudio(page)), "This browser build has no Web Audio");
}

export const audio = (a: Page | FrameLocator) =>
  a.locator("html").evaluate(() => window.readMusic());

// R6.a measure in the page, from the wheel, visibility event or Expand press.
// apps-frame.spec.ts R4/R5 uses the same sheet inputs and hidden property.
type Cause = "pan" | "tab" | "expand" | "direct";
export function visibility(
  page: Page,
  cause: Cause,
  hide: boolean,
  id = "music",
) {
  return page.evaluate(
    ({ cause, hide, id }) => {
      const w =
        document.querySelector<HTMLIFrameElement>(`[data-win="${id}"] iframe`)
          ?.contentWindow ?? window;
      const before = w.readMusic();
      const at = Date.now();
      if (cause === "pan")
        document
          .getElementById("vp")!
          .dispatchEvent(
            new WheelEvent("wheel", { deltaX: hide ? 3000 : -3000 }),
          );
      else if (cause === "expand")
        document
          .querySelector<HTMLButtonElement>('[data-win="castlewars"] .expand')!
          .click();
      else {
        Object.defineProperty(document, "hidden", {
          value: hide,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }
      return { at, before };
    },
    { cause, hide, id },
  );
}
