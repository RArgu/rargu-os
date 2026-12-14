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
  if (reducedMotion || !viewTransitions) {
    if (started) throw new Error("Unexpected View Transition");
    return "instant";
  }
  if (!started || finished !== started)
    throw new Error(
      `View Transitions: ${started} started, ${finished} finished`,
    );
  return "animated";
}
