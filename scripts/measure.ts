// Go/no-go 1 fixes the gate at 60 Hz. Idle frames only check the display mode.
export const interval = 16.7;

export function is60Hz(idle: number) {
  return idle >= interval * 0.9 && idle <= interval * 1.1;
}

export function misses(frames: number[], press: number) {
  if (press < 0 || frames.length < 2 || frames.at(-1)! <= press)
    throw new Error("Missing press or frame times");
  let missed = 0,
    late = 0;
  for (let i = 1; i < frames.length; i++) {
    const gap = frames[i] - frames[i - 1];
    // Go/no-go 1: a long gap can span both sides of the 100 ms cutoff.
    const count = Math.round(gap / interval) - 1;
    for (let j = 1; j <= count; j++) {
      const at = frames[i - 1] + j * interval - press;
      if (at < 0) continue;
      missed++;
      if (at > 100) late++;
    }
  }
  return { missed, late };
}

export function scoreInput(sends: number[]) {
  const slow = sends.filter((ms, i) => ms > i * interval + 8).length;
  return { slow, inputOK: slow <= 2 };
}

export type TraceEvent = {
  name: string;
  pid: number;
  ts: number;
  ph?: string;
  id2?: { local: string };
  dur?: number;
  args?: {
    data?: { type?: string; message?: string };
    frame_reporter?: { state: string; affects_smoothness?: boolean };
  };
};

export function scoreTrace(events: TraceEvent[], tap: boolean) {
  const end = events.find(
    (e) => e.name === "TimeStamp" && e.args?.data?.message === "measure-end",
  );
  if (!end) throw new Error("Missing action end in trace");
  const page = events
    .filter((e) => e.pid === end.pid)
    .sort((a, b) => a.ts - b.ts);
  const inputs = page.filter(
    (e) => e.name === "EventDispatch" && e.ts <= end.ts,
  );
  const press = inputs.find(
    (e) =>
      e.args?.data?.type === "pointerdown" ||
      e.args?.data?.type === "touchstart",
  );
  if (!press) throw new Error("Missing press in trace");
  const from = tap
    ? press
    : inputs.find(
        (e) => e.ts >= press.ts && e.args?.data?.type === "pointermove",
      );
  if (!from) throw new Error("Missing pointermove in trace");

  let dropped = 0,
    lateDropped = 0,
    presented = Infinity;
  // Chrome reuses async IDs. The end of each pair gives the presentation time.
  const pending = new Set<string>();
  for (const e of page) {
    if (e.name !== "PipelineReporter" || e.ts < press.ts) continue;
    const id = e.id2?.local;
    if (e.ph === "e" && id && pending.delete(id)) {
      if (e.ts >= from.ts) presented = Math.min(presented, e.ts);
      continue;
    }
    if (e.ts > end.ts) continue;
    const frame = e.args?.frame_reporter;
    // Sol: FORKED and BACKFILL both count, even if a sequence also presented.
    if (frame?.state === "STATE_DROPPED" && frame.affects_smoothness === true) {
      dropped++;
      if (e.ts - press.ts > 100_000) lateDropped++;
    }
    if (frame?.state === "STATE_PRESENTED_ALL") {
      if (e.ph === "b" && id) pending.add(id);
      else if (e.dur !== undefined && e.ts + e.dur >= from.ts)
        presented = Math.min(presented, e.ts + e.dur);
    }
  }
  if (!Number.isFinite(presented))
    throw new Error("Missing presentation in trace");
  const latency = (presented - from.ts) / 1000;
  const renderOK = dropped <= (tap ? 2 : 0) && lateDropped === 0;
  return { dropped, lateDropped, latency, renderOK };
}

export function transitionMode(
  {
    reducedMotion,
    viewTransitions,
  }: { reducedMotion: boolean; viewTransitions: boolean },
  { started, finished }: { started: number; finished: number },
) {
  if (reducedMotion) {
    if (started) throw new Error("Unexpected View Transition");
    return "instant";
  }
  if (!viewTransitions) throw new Error("View Transitions unavailable");
  if (!started || finished !== started)
    throw new Error(
      `View Transitions: ${started} started, ${finished} finished`,
    );
  return "animated";
}

export function runSummary(
  expected: number,
  runs: { mode: string; ok: boolean }[],
) {
  const instantRuns = runs.filter((r) => r.mode === "instant");
  const instant = instantRuns.length;
  const instantPassed = instantRuns.filter((r) => r.ok).length;
  const passed = runs.filter((r) => r.ok).length - instantPassed;
  // Go/no-go 1: an action that threw still counts toward the required runs.
  const total = expected - instant;
  const exitCode = passed === total && instantPassed === instant ? 0 : 1;
  return { total, passed, instant, instantPassed, exitCode };
}
