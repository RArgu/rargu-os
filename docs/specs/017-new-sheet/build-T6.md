# 017 T6 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-13 |
| Base commit | `960f47c` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct Node checks passed.
The sandbox stopped esbuild before Vitest collected tests or Vite built the site. Playwright could not start its server.

**Unverified** — The lead still needs the production gzip total and the T3 to T6 browser results.
T6 stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,45-49`.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R7, R10 | `site/page.html:35-47` puts the focusable map after Fit. `site/src/minimap.ts:18-74` maps the current window boxes and full view with a 6 px margin. CSS transforms draw nine marks and four view edges. Each mark keeps its center at the 2 px minimum. |
| R10.c | `site/src/minimap.ts:76-139` uses the cached map position. A click centers the selected point. A drag inside the view box keeps the initial grab offset. A press outside centers the view there. Release, cancel, lost capture and blur end the fixed mapping. |
| R7, R10, R11 | `site/src/main.ts:25-58,131-150` measures the panel and map at startup and on resize. The phone inset stays at the folded bar. The observer also tracks panel changes. Lines 72-102 and 173-192 update the map and current project in the existing frame loop. |
| R10.d, R11 | `site/src/gestures.ts:4-18,55-58,237-266` keeps the 64 screen px sheet step and uses 120 sheet px on the focused map. Panel actions cancel active gestures. |
| R11, R15, R17 | `site/src/windows.ts:5-22,43-84,121-156` pairs each box with its button and reports position changes to the frame loop. Navigation focuses the window and fits it at up to 100%. If the map would cover it, the window fits above the map. Reset restores all home coordinates together. |
| R11, R17 | `site/src/panel.ts:12-56` handles the toggle, Escape, focus leaving the panel, navigation and Reset. Lines 58-79 mark the nearest project with `aria-current="location"`. Tools do not compete. The existing link to `/resume` stays unchanged at `site/build-page.ts:132`. |
| R10.a, R11.d | `site/src/site.css:505-511,542-596,629-661` marks the current project and places the map inside the visible edges and safe areas. The phone panel reserves room for the map. Its contents can scroll below the toggle. |
| R10.a–b | `tests/site-e2e/minimap.spec.ts:36-176` checks the initial view, the panel, a simulated 96 px browser bar and rotation to 844 × 390. A real bar drag combines 100 px of pointer travel with 4,900 px of wheel travel. The test checks all marks against the window positions and view edges. A further 100,000 px pan exercises the minimum size. |
| R10.c–d | `tests/site-e2e/minimap.spec.ts:178-274` checks centering, an off-center grab, fixed marks, touch cancellation and round trips by pointer and keyboard. The touch helper waits a frame per event. |
| R10.b, R11.a–d, R15.a | `tests/site-e2e/panel.spec.ts:26-87,89-161,163-196` checks all nine destinations, the nearest project, Reset, the phone bar and Resume. It checks a mark after a window moves with the camera still. It checks navigation and Reset on the next frame under reduced motion. |

**Derived** — Panel moves use T4's immediate camera update, as Fit does (`site/src/main.ts:124-129,163-165`).
The map and nearest project use the full view center. Project and tool navigation use the free view.
The phone bar keeps the same height when the panel opens, so the free view keeps the same top inset.

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. `npm.cmd --version` returned `11.12.1`.
I set `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` for the checks.
The Playwright server also selects the fixture at `playwright.site.config.ts:12-20`.

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `960f47c`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `Test-Path`, `git diff`, `git diff --stat` | Read the instructions, spec, handoffs, references, mock styles, source, tests and changes. |
| `node --input-type=module` with a fixture assertion | Expected exit 1 before T6. The page had 0 focusable maps after Zoom. Exit 0 after T6 with 1 map, 9 navigation buttons and the Resume path. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/gestures.ts site/src/main.ts site/src/minimap.ts site/src/panel.ts site/src/site.css site/src/windows.ts` | Exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write --print-width 100 site/page.html` | Exit 0. Unchanged. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/minimap.spec.ts tests/site-e2e/panel.spec.ts` | Exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/gestures.ts site/src/main.ts site/src/minimap.ts site/src/panel.ts site/src/site.css site/src/windows.ts tests/site-e2e/minimap.spec.ts tests/site-e2e/panel.spec.ts` | Exit 0 on the final files. |
| `npm.cmd run lint` | Exit 0 twice. ESLint and Prettier passed. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 three times, including the final files. |
| `npx.cmd vitest run tests/unit/site` | Exit 1. Vitest could not load the root config. No tests ran. |
| `npm.cmd run site:build` | Exit 1. Fixture page generation and TypeScript passed. Vite could not load the site config. The email scan and size check did not run. |
| `npm.cmd run site:e2e` | Exit 1. The server build failed at the same Vite step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `npm.cmd run site:e2e -- --list`, `npm.cmd run site:e2e:all -- --list` | Passed twice. Discovery listed 176 Chromium cases and 264 cases across all six profiles, in six files before profile skips. |
| `node --input-type=module` with inline jsdom assertions | Exit 0 twice. Both runs passed at all five supplied sizes. |
| `node --input-type=module` with `node:zlib` and `gzipSync` | Exit 0. The eight source files totaled 14,290 bytes gzip. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. Git ignores the generated fixture page. |

**Observed** — esbuild reported the directory error below for all three blocked commands.
Vitest named the root config. Vite and the Playwright server named the site config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected the unit test, build and e2e retries with `Rejected("approval request failed")`.
It gave no further reason. I did not change the sandbox or copy the repo.

**Observed** — The direct checks used the fixture, source modules, simulated pointer capture and manual frames.
The supplied sizes were 360 × 640, 390 × 844, 761 × 700, 1280 × 800 and 844 × 390.
The checks covered navigation, focus, the current project, folding, Reset, drag, clicks, cancellation, lost capture, map arrows and minimum mark sizes.
The checks made `getBoundingClientRect` throw during those interactions.

**Observed** — Separate source gzip sizes in bytes were 2,250 for `main.ts`, 870 for `camera.ts`, 2,569 for `gestures.ts` and 2,074 for `windows.ts`.
The rest were 1,547 for `minimap.ts`, 872 for `panel.ts`, 361 for `email.ts` and 3,747 for `site.css`.

**Unverified** — Go/no-go 2 uses the production JS and CSS total against 27,648 bytes (`site/checks.ts:38-100`).
Browser layout, real touch delivery, layout counts, focus contrast and the T3 to T5 regressions need Playwright.
The mock comparison and S22+ screenshots belong to T11 (`docs/specs/017-new-sheet/tasks.md:71-85`).
The original missing-map cause, real Safari, Samsung Internet and 120 Hz remain unverified.

Deviations: None from T6. The map uses transformed HTML rectangles with the site's theme colors. The reference uses a canvas.

Worked around: None of the sandbox restrictions. The direct checks used the fixture and supplied dimensions.

Hindsight: A 5,000 px drag alone leaves the marks larger than 2 px. The extra pan tests the minimum.

## Handoff

- **Branch and head** — `spec-017-sheet` at `960f47c`. No commit or push.
- **Done** — T6 minimap, panel behavior, browser tests and this report. Lint, TypeScript, test discovery and direct checks passed.
- **Not done** — Lead review, Vitest, the production build, the gzip gate and browser verification of T3 to T6.
- **Files touched** — `site/page.html`, `site/src/gestures.ts`, `site/src/main.ts`, `site/src/minimap.ts`, `site/src/panel.ts`, `site/src/site.css`, `site/src/windows.ts`, `tests/site-e2e/minimap.spec.ts`, `tests/site-e2e/panel.spec.ts`, `docs/specs/017-new-sheet/build-T6.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and site e2e suite. Record the production gzip total and test results before checking T6.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T6 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 20 tests |
| Full unit suite | `npx vitest run` | The same three old failing files as in T1 to T5. No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 8,930 bytes gzip (limit 27 KiB) |
| e2e | `npm run site:e2e` | 147 passed, 29 skipped, on the first run. The skips are by project |
| Look | `site:preview`, 1280 × 800 (start, after the Notes icon) and 390 × 844 (start, panel open) | The minimap shows the nine windows and the view box under the zoom control. The Notes icon puts its window in the free view right of the panel. The nearest project is marked. On the phone the panel opens over the sheet with "close ▴" (as today, `src/sheet/main.ts:50`), and the minimap stays inside the view |

Review of the code: the minimap is drawn from the window data and the camera, with one transformed element for each
mark and for each edge of the view box (`site/src/minimap.ts:35-74`). The mapping stays fixed while a press is held
(`minimap.ts:55-64`). A press inside the view box grabs it with no jump; a press outside moves the view there
(`minimap.ts:93-123`). Map arrows move 120 sheet px, as today (`site/src/gestures.ts`). The map's box and the
visible view edges are measured on resize and on `visualViewport` resize only (`site/src/main.ts`, `measure`). The
nearest project is computed from data (`site/src/panel.ts:57-79`). A project press moves the camera at once; today's
site pans over 320 ms (`src/sheet/view.ts:9`). R11 allows both. **Owner judgment** at the preview: an instant jump
or a short pan.
