# 017 T11 S22+ camera hint

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `004fd3c` |
| Machine | Owner's Windows 11 PC |

## Change

**Observed** with `git diff` and `git grep` against `004fd3c`

- `site/src/main.ts:71,181-192` stops the old glide and sets `will-change: transform` on an accepted press.
  The set tracks the viewport and minimap separately. Both fingers of a pinch share the viewport entry.
  Release requests a frame even after a tap or a long pause.
- `site/src/gestures.ts:18-19,99-107,144-155,183-190,225-258` covers pan, pinch, bar drag and Safari gestures.
  Release, cancel, lost capture and blur use the same cleanup. Edge scroll still runs in `site/src/windows.ts:167-180`.
- `site/src/minimap.ts:109-129,141-154` sets the hint before a possible jump and releases it with capture.
- `site/src/main.ts:77-79,86-111,196-201` keeps the hint through pauses and glides.
  The first frame with no press, camera change or glide clears it for sharp text (Approach 4).
  Keyboard, wheel, button and navigation moves still set the hint on the first moving frame.
  The diff adds no layout reads or per-frame listeners.

**Inferred** — Preparing the layer at press time may reduce the cost of the first camera move.
The lead reported missed refreshes near frame 8 with `node scripts/measure-phone.ts`.
The cause and the effect on the S22+ remain **Unverified** (Go/no-go 1, `docs/specs/017-new-sheet/spec.md:348-351`).

## Regression test

**Observed** with `git diff` — `tests/site-e2e/camera.spec.ts:419-437,556-616` shares the CDP touch helper and fixed flick timestamps.
The test uses one finger on both phone profiles and the mouse at 1280 × 800 (`playwright.site.config.ts:5-6,30-39`).
It checks the idle style, a press before movement, a 120 px pan, two frames without input, the glide and the final position.
It expects `will-change` to return to `auto`. R15.b still changes the motion preference during a glide at lines 643-660.

**Derived** — The original code only set the hint after camera movement (`git grep -n willChange HEAD -- site/src/main.ts`, lines 101-107).
It would fail the press assertion at `tests/site-e2e/camera.spec.ts:598`. I did not run Playwright.

## Commands and results

**Observed** in PowerShell at the repository root. I set the fixture for the DOM check, Prettier, lint and TypeScript.
I also set npm to offline mode for Prettier, lint and TypeScript.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git branch --show-current`, `git rev-parse --short HEAD`, `git log -1 --oneline` | Exit 0. Clean start on `spec-017-sheet` at `004fd3c`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `Select-Object`, `git grep`, `git ls-files --eol` | Inspected the instructions, spec, task, source, tests and settings. Two lookup errors for absent files `eslint.config.js` and `.eslintignore`. The settings are in `.eslintrc.cjs`. All four changed source and test files use LF. |
| `rg -n` | Two searches gave `CommandNotFoundException`. Used `Select-String` and `git grep`. |
| `node --version` | Exit 0. `v24.15.0`. |
| `npm --version`, `npm run lint` | Exit 1 each. PowerShell rejected unsigned `C:\Program Files\nodejs\npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `node --input-type=commonjs` with an inline DOM check | Before the source change, exit 1 at `AssertionError [ERR_ASSERTION]: touch press`, `'' !== 'transform'`. After the change, exit 0. Output below. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/main.ts site/src/gestures.ts site/src/minimap.ts tests/site-e2e/camera.spec.ts` | Exit 0. Formatted only `camera.spec.ts`. The other three files were unchanged. |
| `npm.cmd run lint` | Exit 0. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0. No diagnostics. |
| `node --input-type=module -e` with `node:zlib`, then `git show HEAD:site/src/<file>` and `node --input-type=module -e` | Exit 0. The 11 source files totaled 20,490 bytes gzip. Separate gzip sizes for the three edited sources increased by 142 bytes. Details below. |
| `git diff`, `git diff --stat`, `git diff --numstat`, `git diff --check` | Exit 0. Four tracked files changed, 78 insertions and 18 deletions. No whitespace errors. |

The in-memory check ran the sheet code in jsdom with one test window, simulated capture, pointer events and a manual frame clock.
It checked the inline hint, camera movement and cleanup on the first idle frame.

```text
PASS: touch glide and mouse glide with reduced motion enabled mid-glide
PASS: tap, cancel, lost capture, blur, pinch, edge drag, minimap and overlapping presses
PASS: Safari gesture and wheel
```

| Source gzip bytes | Base | Changed | Increase |
| --- | ---: | ---: | ---: |
| `gestures.ts` | 2,889 | 2,910 | 21 |
| `main.ts` | 2,537 | 2,651 | 114 |
| `minimap.ts` | 1,795 | 1,802 | 7 |

**Unverified** — Go/no-go 2 measures built assets at `site/checks.ts:38,70,89-90` and `tests/site-e2e/requests.spec.ts:45`.
The source comparison cannot confirm the 27 KiB limit.
The lead still needs the browser checks at `tests/site-e2e/camera.spec.ts:431,466,580,643` and `tests/site-e2e/windows.spec.ts:73`.

Deviations: None. This requested handoff is the only file outside the source and test paths.

Worked around: None. The Windows npm launcher ran in the same sandbox. I did not start esbuild or copy the repository.

Hindsight: The 15 px limit delays pending taps at `site/src/gestures.ts:95,123-128`.
Ordinary paper pans and pinches can move on the first input at lines 132-140. The frame number alone cannot identify the cause.

## Handoff

- **Branch and head** — `spec-017-sheet` at `004fd3c`. No commit, push or deploy.
- **Done** — Press and release handling, regression coverage, lint, type check and the in-memory DOM check.
- **Not done** — Vitest, Playwright, production build, layout counts, production gzip size and the S22+ measurement.
- **Files touched** — `site/src/main.ts`, `site/src/gestures.ts`, `site/src/minimap.ts`, `tests/site-e2e/camera.spec.ts` and `docs/specs/017-new-sheet/build-T11-phone-fix.md`.
- **Next step** — Claude reviews the diff and runs `npm test`, `npm run site:build` and `npm run site:e2e` with the fixture.
  Check R7.a, R7.b, R15.b and the 27 KiB limit. Run `node scripts/measure-phone.ts` against the preview on the S22+ at 60 Hz.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed** on the owner's PC and S22+ (Chrome 159, 60 Hz, portrait), base `004fd3c`, the change uncommitted.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Build and size | `DPOS_EMAIL=tests/fixtures/sheet-content/email.json npm run site:build` | Pass, 11,467 bytes gzip |
| Site e2e | `npm run site:e2e` | 239 passed, 0 failed |
| Phone, before the fix | `node scripts/measure-phone.ts` (two runs) | 14/21 and 13/21. Pans and pinches: 1 to 3 misses at frame 8 (130 to 180 ms, where the camera starts), some later (frames 30, 58) |
| Phone, after the fix | the same | 14/21. Every pan and pinch miss is at most 1, at frame 6 or 7 (100 to 128 ms); no later misses in pans. Drags 0 |

A run in landscape (the owner turned the phone for R10.e during it) gave 10/21 with "Start point misses paper"; it is not counted.

A phone trace (`Tracing.start` in a temporary copy of the script) showed: pinch, a 15.6 to 17.4 ms `BeginMainFrame` with
about 10 ms of `Document::recalcStyle`; pan, no long main-thread task, raster tasks of 4 to 6 ms and one 17 ms GPU task.
Inferred: `render()` writes the inherited custom property `--ring` on the world on every zoom change, and the first
camera frame waits for tiles. The owner chose one more fix round (2026-12-14).

## Round 6

**Observed** with `git diff` and `git grep -n` against `225abbf` on 2026-12-14.

- `site/src/main.ts:78-86,133-134` sets `--ring` on the focused element inside the world. It checks the inline
  value on focus and zoom. The width stays `ceil(2 / z)` px. A pinch with focus outside the world writes no ring.
- `site/src/site.css:452-455` keeps the expanded window and its focused control at 2 px. The inline width applies
  again on Restore. The colors, backing bands and button limit stay the same at lines 170-172, 232-239 and 333-335.
- `site/src/main.ts:75,88-90,111-144,200-204` skips repeated layer hints, grid positions and rounded percentages.
  An active glide still requests its next frame if the camera has not moved. The transform now waits for a change.
  The grid size already depended only on a change in zoom.
- `site/src/minimap.ts:19-37,67-73,84-95` compares the last transform string for each mark and the view box.
  The view box already skipped unchanged widths and heights.
- `site/src/windows.ts:40,53-62,184-188` already skipped identical coordinates and rendered only moved windows.
  It now drops a pending translation when two moves cancel before the frame.
- `site/src/panel.ts:75-78` already skipped `aria-current` when the nearest project stayed the same. No edit.
  Only startup and resize set `--view-right`, `--view-bottom` and `--bar-zoom` (`site/src/main.ts:27-50,66,155-157,184-189`).
  The diff adds no layer, containment rule or layout read.

**Inferred** — Scoping the ring may reduce the style cost of the pinch in the lead's trace at lines 114-117.
The trace also showed raster and GPU work during a pan. The effect on missed refreshes is **Unverified**.

### Regression test

**Observed** with `git diff` — `tests/site-e2e/camera.spec.ts:419-429,466-504` uses CDP touch on both phone profiles.
It counts `setProperty` calls after startup. It focuses the first window and checks the zoom after each of four moves.
It expects zero world writes and one write each of 4, 3 and 2 px on the window, including the initial focus.

### Commands and results

**Observed** in PowerShell at the repository root. For the Node and npm checks I set the test fixture and offline mode.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git branch --show-current`, `git rev-parse --short HEAD`, `git log -1 --oneline` | Exit 0. Clean start on `spec-017-sheet` at `225abbf`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `git grep -n`, `git ls-files --eol` | Exit 0. Inspected the instructions, spec, code, tests and settings. All six files use LF. |
| `node --version` | Exit 0. `v24.15.0`. |
| `node --input-type=commonjs` with an inline jsdom check | Original code exited 1 at 360 px. The world received `["3px","3px","3px","2px"]`. The focused window received `[]`. After the ring change, exit 0 at both widths. |
| `node --input-type=commonjs` with additional setter counters | Exit 1 before the window fix. Two opposite Alt+Arrow moves repeated `window.translate 384px 100px`. Exit 0 after the fix and on the final run below. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/main.ts site/src/minimap.ts site/src/site.css tests/site-e2e/camera.spec.ts` | Exit 0. Only the test needed formatting. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/windows.ts` | Exit 0. Formatted `windows.ts`. |
| `npm run lint` | Exit 1. PowerShell rejected unsigned `C:\Program Files\nodejs\npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `node --input-type=commonjs` with `node:zlib` and `git show HEAD:site/src/<file>` | Exit 0. Separate gzip sizes for all 11 source files totaled 20,490 bytes before and 20,938 after (+448). |
| `git diff`, `git diff --stat`, `git diff --check` | Exit 0. Before this report, five files changed, 94 insertions and 22 deletions. No whitespace errors. |

The in-memory check used the nine window positions, simulated pointer capture and a manual frame clock.
It ran the sheet code with synthetic pointer, wheel and keyboard input. It did not run Playwright.

```text
360 pinch {"world":[],"focused":["4px","3px","2px"]}
360 PASS focus changes, zoom limits and press cleanup
360 PASS whole grid step, eight small zoom steps
360 repeat property writes []
360 PASS no duplicate writes
360 PASS no geometry reads, panel updates 4
360 PASS reduced motion at release and mid-glide
390 pinch {"world":[],"focused":["4px","3px","2px"]}
390 PASS focus changes, zoom limits and press cleanup
390 PASS whole grid step, eight small zoom steps
390 repeat property writes []
390 PASS no duplicate writes
390 PASS no geometry reads, panel updates 4
390 PASS reduced motion at release and mid-glide
```

**Unverified** — Go/no-go 2 counts built assets (`site/checks.ts:38-40,70,89-90`, `tests/site-e2e/requests.spec.ts:36-45`).
The source sizes cannot confirm that limit. The browser checks for R7, R8, R15 and R17.c remain with the lead.

Deviations: None. This requested report is the only edit outside the source and test paths.

Worked around: None. The Windows npm launcher ran in the same sandbox. I did not start esbuild or copy the repository.

Hindsight: Three different zoom levels produced the same 3 px width. Counting writes caught the repeats that a final width check would miss.

### Handoff

- **Branch and head** — `spec-017-sheet` at `225abbf`. No commit, push or deploy.
- **Done** — Scoped the ring, skipped duplicate writes, added the phone regression test and ran lint, TypeScript and the DOM checks.
- **Not done** — Vitest, the production build, Playwright, built gzip size and the S22+ measurement.
- **Files touched** — `site/src/main.ts`, `site/src/minimap.ts`, `site/src/site.css`, `site/src/windows.ts`, `tests/site-e2e/camera.spec.ts` and `docs/specs/017-new-sheet/build-T11-phone-fix.md`.
- **Next step** — Claude reviews the diff and runs `npm test`, `npm run site:build` and `npm run site:e2e` with the fixture.
  Check the 27 KiB limit and focus contrast in both themes. Run `node scripts/measure-phone.ts` on the S22+ in portrait at 60 Hz.
- **Method** — agent-skills: n/a (builder)

### Lead verification, round 6 (Claude, 2026-12-14)

**observed**, base `225abbf`. `--ring` now lives on the focused element only (`updateRing`); the four rules that read it
read it on the focused element or its child (`site/src/site.css:171,235,334-335`), and `#card` keeps its 2 px fallback.
Other per-frame writes are skipped when unchanged.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Build and size | fixture `site:build` | Pass, 11,642 bytes gzip |
| Site e2e | `npm run site:e2e` | 241 passed, 0 failed |
| Phone (S22+, portrait, 60 Hz) | `node scripts/measure-phone.ts` | 15/21. Drags 6/6, pinch 2/3, paper pan 1/3, still pan 1/3, Expand 2/3 (run 1: 3 missed, 1 after 100 ms), Restore 3/3. Every pan and pinch miss is 1, within 100 ms |
