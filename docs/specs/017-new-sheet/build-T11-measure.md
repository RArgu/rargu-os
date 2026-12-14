# 017 T11 phone measurement for Go/no-go 1

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `77b327c` |
| Machine | Owner's Windows 11 PC |

**Observed** with `node scripts/measure-phone.ts --dry` on the existing preview at `http://localhost:4174`.
Desktop Chromium passed 21/21 for each hint after the timer change. The S22+ result remains **Unverified**.

## Changes

**Observed** with `git diff` and `Get-Content`. The owner chose Sol's order in `docs/review/spec-017-gonogo1-sol.md:6,39,47-49`.

- `scripts/measure-phone.ts:24-31,52-96,353-365` adds and checks `--hint`. The default `site` leaves the page alone.
  Only the test page gets the override on `#world.style.willChange`.
  The `none` mode blocks writes before the module runs. The `prepared` mode keeps `transform` after startup.
- `scripts/measure-phone.ts:149-203` keeps the 49 points, touch start, tap sequence and 200 ms hold.
  The first deadline is time zero after the start frame. Each later deadline adds 16.7 ms from that origin.
  The script sends moves in order, collects all replies and then holds before release.
  `scripts/measure.ts:27-30` fails input on the third send more than 8 ms late.
- `scripts/measure-phone.ts:205-318` records one trace per timed action on the input session.
  The page marks the frame after release or transition completion. The 600 ms transition timeout still fails an unfinished transition.
  Chrome has 150 ms after the mark to finish reports. Later frame starts do not count.
  The recorder restores the transition method and removes listeners in `finally`.
- `scripts/measure.ts:32-99` selects the renderer by the page mark and starts at its first `pointerdown` or `touchstart` dispatch.
  It counts `STATE_DROPPED` only with `affects_smoothness === true`.
  The latency ends at the first `STATE_PRESENTED_ALL` completion after the first move, or after the press for taps.
  A missing press, move, mark or presentation fails the sample.
- `scripts/measure-phone.ts:353-436` keeps the idle check and reads geometry outside the recording.
  Each run shows the sends, input result, drops, rAF counts and latency. Each action gets three drop counts and a median.
  The gate requires zero drops for gestures. A tap may drop up to two frames through 100 ms from dispatch.
  The old `misses()` still uses the pointer timestamp and serves as a diagnostic (`scripts/measure.ts:8-25`, `docs/specs/017-new-sheet/spec.md:71,348-351`).

## Tests

**Observed** with `Get-Content` in `tests/unit/site/measure.test.ts`.

- Lines 26-130 cover separate renderer processes, unordered events, reused IDs, FORKED, BACKFILL, ignored drops, cutoff times and incomplete traces.
- Lines 132-182 cover the 8 ms threshold and replay with 48 outstanding replies. The test checks order, deadlines, frame waits and release.
- Lines 239-285 check method restoration, frame cancellation and CDP listener cleanup after failed input.

## Commands and results

**Observed** in PowerShell in the repository. I used the test fixture and offline npm settings for the checks.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet` at `77b327c`. Git warned about access to the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Get-Command`, `Select-String`, `Test-Path`, `git grep`, `git ls-files --eol` | Inspected instructions, callers, settings, source and tests. The three TypeScript files use LF. |
| `rg -n` | PowerShell returned `CommandNotFoundException`. Used `Select-String` and `git grep`. |
| `node --version` | Exit 0. `v24.15.0`. |
| `node --input-type=module -e` | Chromium executable present. Local preview HEAD returned 200. Before implementation, importing `scoreTrace` exited 1 with a missing export. |
| `node node_modules/vitest/vitest.mjs run tests/unit/site/measure.test.ts` | Exit 1 before and after implementation. No tests ran. esbuild reported `Cannot read directory "../../..": Access is denied.` and could not resolve `vite.config.ts`. |
| `node node_modules/prettier/bin/prettier.cjs --write scripts/measure-phone.ts scripts/measure.ts tests/unit/site/measure.test.ts` | Exit 0 twice. The second pass left all three files unchanged. |
| `npm run lint` | Exit 1. PowerShell rejected unsigned `npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `node --input-type=module` with inline Playwright probes | Exit 0. Chromium 153.0.8010.12 returned paired reporters with reused IDs. The style setter blocked a clear. Reduced-motion Expand and Restore restored the method and passed at 26.155 and 54.559 ms. |
| `node --input-type=module` with inline assertions | Exit 0 before and after the timer change. Trace filtering, latency, limits, missing data, rAF, totals, send thresholds, replay order, hold and failure cleanup passed. |
| `node --input-type=module` with 96 deadlines per timer setting | Exit 0. For wake margins of 0, 4, 8, 2 and 6 ms, the counts over 8 ms late were 43, 21, 0, 34 and 10. |
| `node scripts/measure-phone.ts --dry --hint=bogus` | Expected exit 1. `--hint must be site, none or prepared`. |
| `node scripts/measure-phone.ts --dry --drag-selector=.missing` | Expected exit 1, 15/21. Six drags failed with `Missing target: .missing`. Each drag summary showed `dropped=[-, -, -]`. |
| `git diff --check`, `git diff --stat`, `git diff --numstat` | Exit 0. No whitespace errors. Three tracked files changed, 453 insertions and 45 deletions. This report is new. |

### Desktop Chromium on the local preview

**Observed** with the commands below. Each idle check measured 16.70 ms.
Before the timer change, the three failed actions reported `input late` and zero drops.
The final replay wakes the Windows timer 8 ms early and yields to Node until the deadline.

| Command | First run | Final run |
| --- | --- | --- |
| `node scripts/measure-phone.ts --dry` | Exit 0, 21/21 | Exit 0, 21/21 |
| `node scripts/measure-phone.ts --dry --hint=none` | Exit 1, 20/21. Pinch 3 had 3 late sends. | Exit 0, 21/21 |
| `node scripts/measure-phone.ts --dry --hint=prepared` | Exit 1, 19/21. Edge drag 1 had 10 late sends. Window drag 2 had 4. | Exit 0, 21/21 |

All final actions reported `dropped=[0, 0, 0]` and zero rAF misses. All 45 gestures logged 48 sends each. None exceeded the 8 ms allowance.
The medians below use milliseconds from first move or tap press to presentation.

| Action | site | none | prepared |
| --- | ---: | ---: | ---: |
| Window drag | 4.3 | 5.3 | 3.9 |
| Edge drag | 4.4 | 5.1 | 4.0 |
| Paper pan | 7.3 | 7.8 | 8.1 |
| Still pan | 7.4 | 7.2 | 7.0 |
| Pinch | 7.6 | 8.8 | 8.2 |
| Expand | 26.9 | 20.9 | 17.8 |
| Restore | 67.1 | 65.5 | 69.5 |

**Derived** from `scripts/measure-phone.ts:180-197` and `scripts/measure.ts:69-98`. Node send times do not establish arrival cadence over USB.
The first presentation after dispatch can include work already in progress. The score does not identify the first frame containing a particular transform.

Deviations: None from the builder request. I left the spec and the site unchanged.

Worked around: None. The Windows npm launcher ran in the same sandbox. I used the running local preview.

Hindsight: Windows timer delays alone failed three early runs. Keeping the input check separate made the cause visible.

## Handoff

- **Branch and head** — `spec-017-sheet` at `77b327c`. No commit, push or deploy.
- **Done** — Replay, trace scoring, per-action summaries, three hint modes, unit test changes and desktop checks.
- **Not done** — Vitest could not start. I skipped the full test and e2e builds, which write outside the four requested files
  (`package.json:17-24`, `scripts/build-resume-html.ts:74`, `playwright.config.ts:21`, `playwright.site.config.ts:21`, `site/build-page.ts:238`).
  The S22+ gate remains **Unverified**.
- **Files touched** — `scripts/measure-phone.ts`, `scripts/measure.ts`, `tests/unit/site/measure.test.ts`, `docs/specs/017-new-sheet/build-T11-measure.md`.
- **Next step** — Claude reviews the diff and runs the tests with the fixture. On the S22+ at 60 Hz, run `node scripts/measure-phone.ts`.
  Repeat with `--hint=none` and `--hint=prepared`. Check the input results before comparing the three sets of drops and latencies.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Diff read: `scripts/measure.ts` (`scoreInput`, `scoreTrace`), `scripts/measure-phone.ts` (60 Hz `play`,
trace per action, `--hint`). `npm run lint`: pass. `npx vitest run tests/unit/site`: 6 files, 41 passed.
`node scripts/measure-phone.ts --dry` (desktop Chromium): 21/21.

Phone (S22+, portrait, 60 Hz, input OK in every run, 0/48 moves over 8 ms late):

| Variant | Runs passed | Drags (window, edge) | Paper pan | Still pan | Pinch | Expand | Restore |
|---|---|---|---|---|---|---|---|
| `site` (hint from press) | 5/21 | [2,1,0], [0,1,1] | [2,2,2] | [2,2,2] | [2,1,2] | [4,4,4] | [1,1,1] |
| `none` | 11/21 | [0,0,0], [1,5,0] | [1,0,1] | [0,0,1] | [2,2,3] | [3,2,1] | [1,1,1] |
| `prepared` (layer kept) | 13/21 | [1,1,0], [0,0,0] | [0,0,0] | [0,0,1] | [0,0,0] | [1,2,4] | [2,2,2] |

Numbers are dropped frames per run (Chrome `PipelineReporter`, affects smoothness). Owner decision 2026-12-14: keep
the layer (simplest code that scales); the phone gate moves to a later phone session.
