// Go/no-go 1 fixes the gate at 60 Hz. Idle frames only check the display mode.
const interval = 16.7;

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
