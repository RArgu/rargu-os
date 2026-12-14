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
