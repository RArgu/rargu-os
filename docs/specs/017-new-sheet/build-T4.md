# 017 T4 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `d2e57ae` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct Node assertions passed.
The sandbox stopped esbuild before Vitest collected tests or Vite built the site. The Playwright server did not start.

**Unverified** — The lead still needs to run the site tests and measure the production gzip total.
T4 stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,35-39`.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R6, R12, R15 | `site/src/camera.ts:1-36` maps screen and sheet points. Zoom keeps the anchor under the pointer or moving midpoint. Lines 38-63 fit the bounds and place CastleSiege. Lines 65-81 use a 0.18 s decay and a 20 px/s stop speed. |
| R3, R6, R7 | `site/src/main.ts:19-50,105-117` reads the nine home boxes from the generated inline styles. It measures the view and panel at start and on resize. It updates the start view until the first camera input. Lines 143-156 add `sheet` after setup succeeds and undo setup on error. |
| R6, R8, R15 | `site/src/main.ts:57-103,118-142` writes one world transform and shifts the viewport background by the camera offset modulo the major spacing. Only zoom changes update the spacing and percentage. The first idle frame clears `will-change`. Reduced motion skips a new glide or finishes an active one at its endpoint. |
| R6, R13 rules 1 and 5 | `site/src/gestures.ts:17-110` captures pointers, pans, pinches, samples flick speed and clears both contacts on release, cancellation or lost capture. Lines 41-46 reserve a first bar press for T5. Lines 112-201 handle wheel units, Ctrl, Meta, Safari gestures, buttons and keys. |
| R3, R6, R13 | `site/page.html:22,35-42` makes the sheet focusable by script and adds the zoom group after the windows. `site/src/site.css:114-153,191-200` clips the viewport, prevents native pan and disables iframe input during gestures. Lines 354-367,481-533,540-564 style the controls and measure the folded panel before startup. |
| Unit tests | `tests/unit/site/camera.test.ts:20-83` covers coordinate conversion, limits, moving anchors, home and distant bounds, glide, and desktop and phone starts. |
| R3.a, R12.a | `tests/site-e2e/camera.spec.ts:61-124` uses `page.addInitScript` to make `ResizeObserver.prototype.observe` throw. It checks the expected error, reading order and scrolling. A separate test checks CastleSiege and the percentage. The T3 test with JavaScript off stays in `tests/site-e2e/page.spec.ts:34-85`. |
| R6.a–f | `tests/site-e2e/camera.spec.ts:126-344,392-433` tests mouse, wheel, keyboard, resize, Safari events, touch, both Fit cases, zoom limits and focus. |
| R7.a–b | `tests/site-e2e/camera.spec.ts:346-467` checks that the layout counters work before it counts reads. It tests a touch pan and pinch, mouse pan, wheel, keys and Fit. CDP measures the layout count for 64 pan moves. The drag check belongs to T5. |
| R8.a, R15.a–b | `tests/site-e2e/camera.spec.ts:469-522` checks the grid layer at 12 combinations of position and zoom. Lines 523 onward set fixed event timestamps for a flick and test release, Fit and a preference change during glide. |

**Observed** — There is no site test hook. Tests read the transform with `DOMMatrix` and inspect the viewport background (`tests/site-e2e/camera.spec.ts:17-25,469-522`).
The 360 × 640 case changes InstaCAD's starting x from 2,400 to 7,400 in the local HTML response (`camera.spec.ts:294-314`).
This exercises the Fit button before T5 adds drag. T5 must keep the boxes used by Fit current (`site/src/main.ts:19-25,131-133`).

**Derived** — I used the free view center for desktop startup and Fit, including the 10% floor.
Phones keep today's 16 px side margins and 16 px below the bar (`src/sheet/view.ts:484-493,526-531`).
At 360 px, the start zoom is 328 / 620. A 44 sheet px bar would measure 23.28 CSS px.
T5 should check R9.f and R9.g at that width (`docs/specs/017-new-sheet/spec.md:165-168`).

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. `npm.cmd --version` returned `11.12.1`.
I set `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` for the checks.
The Playwright server also sets that fixture (`playwright.site.config.ts:12-20`).

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `d2e57ae`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Select-String`, `git diff` | Read the task, references, code and diff. PowerShell could not find `rg` for two searches. `Select-String` found the CSS rules and research headings. |
| `node --input-type=module -e` with a jsdom assertion on the fixture page before T4 | Expected exit 1. The T3 page had 0 zoom buttons. The assertion expected 3. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/camera.ts site/src/gestures.ts site/src/main.ts site/src/site.css tests/unit/site/camera.test.ts` | Passed. |
| `node node_modules/prettier/bin/prettier.cjs --write --print-width 100 site/page.html` | Passed. The head stayed on the required lines. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/camera.spec.ts` | Passed twice. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/main.ts site/src/gestures.ts tests/site-e2e/camera.spec.ts` | Final format passed. |
| `node node_modules/typescript/bin/tsc --noEmit` | Passed before the browser tests. The first run with those tests failed at `tests/site-e2e/camera.spec.ts(28,24)` with TS2589, `Type instantiation is excessively deep and possibly infinite.` Both subsequent runs passed after the wheel helper excluded `view` and `relatedTarget`. |
| `npm.cmd run lint` | Exit 0 twice, including the final run. ESLint and Prettier passed. |
| `npx.cmd vitest run tests/unit/site` | Exit 1. Vitest could not load the root config. No tests ran. |
| `npm.cmd run site:build` | Exit 1. Page generation and TypeScript passed. Vite failed to load the site config. The email scan and production size check did not run. |
| `npm.cmd run site:e2e` | Exit 1. The fresh build failed at the same Vite step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No camera or T3 tests ran. |
| `npm.cmd run site:e2e -- --list` | Exit 0. First 80 cases, then 84 after the resize test. The final list has 60 camera cases and 24 T3 cases across four Chromium projects, before profile skips. |
| `npm.cmd run site:e2e:all -- --list` | Listed 126 cases in two files across six projects. Discovery only. |
| `node --input-type=module -e` and `node --input-type=module` with inline assertions | Exit 0. The camera checks and both runs with jsdom passed. Details below. |
| `node --input-type=module -e` with `node:zlib` and `gzipSync` | Exit 0. Source total 8,031 bytes gzip. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. The generated fixture page is ignored. |

**Observed** — All three blocked commands reported the directory error below.
Vitest reported the root config path. The build and Playwright server reported the site config path.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected retries of the site unit tests, build and e2e commands with `Rejected("approval request failed")`.
It gave no further reason. I did not change the sandbox or copy the repo.

**Observed** — Direct Node checks used the fixture HTML, the source modules, jsdom, simulated pointer capture and supplied view dimensions.
The nine generated boxes matched `LAYOUT`. The home bounds measured 2,600 × 1,434 sheet px.
The distant box measured 7,600 × 1,434. At 10%, its center mapped to (180, 355) with a simulated 70 px phone inset.
The checks covered coordinate conversion, anchored zoom, glide, capture cleanup, wheel units, keys, changed view data, controls, Safari events and listener removal.
The four start zooms were 100%, 92.10%, 57.74% and 52.90% at widths 1,280, 761, 390 and 360.

**Observed** — Separate source gzip sizes were 1,757 bytes for `main.ts`, 870 for `camera.ts`, 1,985 for `gestures.ts`, 361 for `email.ts` and 3,058 for `site.css`.

**Unverified** — Go/no-go 2 requires the built JS and CSS total against 27,648 bytes (`site/checks.ts:38-100`).
The source measurement cannot establish a pass. Browser behavior, layout counts, the visual comparison, real Safari, Samsung Internet and 120 Hz remain unverified.
The full mock comparison belongs to T11 (`docs/specs/017-new-sheet/tasks.md:79-85`).

Deviations: The distant Fit test supplies the moved coordinates in the HTML. T5 owns the drag itself.

Worked around: No sandbox restrictions. The direct checks used the source and the fake address.

Hindsight: Keep DOM objects out of the wheel options that Playwright serializes. The two unused fields caused TS2589.

## Handoff

- **Branch and head** — `spec-017-sheet` at `d2e57ae`. No commit or push.
- **Done** — T4 camera, gestures, start view, grid, controls, tests and this report. Lint, TypeScript and direct checks passed.
- **Not done** — Vitest, the production build, the gzip gate and browser verification, including T3. The lead has not reviewed the diff.
- **Files touched** — `site/page.html`, `site/src/camera.ts`, `site/src/gestures.ts`, `site/src/main.ts`, `site/src/site.css`, `tests/unit/site/camera.test.ts`, `tests/site-e2e/camera.spec.ts`, `docs/specs/017-new-sheet/build-T4.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and site e2e suite. Record the production gzip total and results before checking T4.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T4 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass (before and after the lead's change) |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 20 tests in 4 files |
| Full unit suite | `npx vitest run` | 15 failed, 984 passed, 1 skipped. The same three old files as in T1 to T3. No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 5,712 bytes gzip (limit 27 KiB) |
| e2e | `npm run site:e2e` | 75 passed, 9 skipped, before and after the lead's change. The skips are by project, as the acceptance lines say (for example R6.e's 10% case only at 360 × 640, R7.b only on desktop Chromium, the pinch only with touch). The T3 page tests still pass |
| Look | `site:preview`, screenshots at 1280 × 800 (start, 10%, fit) and 390 × 844 (start) | Desktop: 100%, CastleSiege in the free view right of the panel. Phone: CastleSiege fills the width at 58% below the folded bar. Fit shows all nine windows |

Review of the code: the camera is pure math (`site/src/camera.ts`); one frame loop runs only while something moves
and writes the world `transform`, the grid position and size, and the percent readout (`site/src/main.ts:61-96`).
The view and the insets are measured only at start and on resize (`main.ts:27-42,105-117`). A start error removes
the listeners and leaves the column (`main.ts:146-156`). The gestures follow touch rules 1 and 5
(`site/src/gestures.ts:38-103`). No test hook is in the site code.

**Lead change.** At 10% the minor grid lines were 2.4 px apart and covered the paper like a mesh (screenshot). Today's
grid lines thin out as the sheet zooms out, so today has no mesh. The minor lines now fold into the major lines when
they would be under 8 px apart (`site/src/main.ts`, the grid size; the R8.a test expects the same rule). R8 still
holds: the grid fills the view, moves with the paper, and (0, 0) is on a major line. **Owner judgment** at the
preview: the grid at low zoom.

Notes for later tasks:

1. The zoom control sits at the bottom right and covers part of a window on the phone start view. T6 puts the
   minimap under it (R10).
2. R6.e's far window is set in the HTML by the test, because drag is T5. T5 can add a drag-based case.
