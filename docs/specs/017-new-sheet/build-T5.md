# 017 T5 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `5eedef1` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct Node checks passed.
The sandbox stopped esbuild before Vitest collected tests or Vite built the site.
Playwright could not start its server.

**Unverified** — The production gzip total, T3 to T5 browser behavior and the CDP layout count need the lead's checks.
T5 stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,40-43`.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R7, R9 | `site/src/windows.ts:5-12,23-43,99-152` reads each home box from the generated page. It keeps the grab point in sheet pixels. Each frame applies edge travel before it positions the window. Release keeps the last pointer position. Only the frame writes `translate`. |
| R6, R7, R9 | `site/src/main.ts:20-42,57-95,122-146` starts from the original CastleSiege box. Fit uses the current boxes. Window updates run before the camera's idle check. The frame also sets the ring width for the zoom. |
| R9, R13 rules 2, 4 and 5 | `site/src/gestures.ts:48-116` captures on the bar, control or viewport. A second finger cannot join a drag. A move over 15 CSS px uses the full displacement and cancels the control click. Lines 119-164 release capture, clear the gesture and keep drags out of the glide calculation. |
| R9, R17 | `site/src/windows.ts:15-20,41-97,127-132` raises windows with `z-index`. Keyboard and programmatic focus reveal the whole box with a 6 px margin. An active press keeps the camera still. Alt + arrows move 24 sheet px. Home, ⌂ and a bar double-click reset the box. |
| R17, W12 | `site/build-page.ts:188` makes each region a Tab stop. The panel, project windows, Quick tools windows and zoom buttons already have the required order in `site/page.html:10-43` and `site/src/layout.ts:13-108`. |
| R9, R17 | `site/src/site.css:201-224,258-291,565-577` adds a paper band around outer rings. Bar buttons use ink on chrome. The held shadow changes immediately to 14 × 18 px offsets. Touch bars and buttons use 44 px. Stills fit the space left by the taller bars so the footers stay inside the windows. |
| R6.e, R6.f | `tests/site-e2e/camera.spec.ts:294-351` drags InstaCAD by 5,000 sheet px at 100% zoom. The pointer moves 100 px and wheel input moves the paper 4,900 px the other way. Focus must change the camera while all four native scroll offsets stay zero. |
| R7.a–b, R9.a–c | `tests/site-e2e/windows.spec.ts:65-262` checks the layout counters, five-layout budget for 64 moves, grab at four zooms, shadow, release, lost pen capture and one second of edge travel. |
| R9.d–g, R13 | `tests/site-e2e/windows.spec.ts:263-432` checks overlap and DOM order, both pointer resets, phone targets, small bars, second contact, cancellation, iframe input and control movement versus taps. |
| R17.a, R17.c, R9.e | `tests/site-e2e/keyboard.spec.ts:4-122` follows Tab through the panel, regions, controls and zoom buttons. It checks visible focus, free view and contrast against the adjacent band or fill in each theme. Lines 124-155 check Alt + arrows and Home without a sheet pan. |

**Derived** — The 360 px phone starts at 328 / 620 zoom (`tests/unit/site/camera.test.ts:79-83`).
At that zoom 44 sheet px give 23.28 CSS px.
The CSS keeps the 44 px size. A local CSS zoom of 46 / 44 gives 24.34 CSS px on this phone.
The 390 px phone needs no adjustment. The camera and its 16 px margins stay unchanged.
The touch rule uses the adjusted height and the current camera zoom (`site/src/main.ts:36-42`, `site/src/gestures.ts:58-66`).

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. `npm.cmd --version` returned `11.12.1`.
For the checks I set `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'`.
The Playwright server also selects this fixture (`playwright.site.config.ts:12-20`).

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `5eedef1`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat` | Inspected the spec, task, T4 handoff, references, mock styles, source, tests and changes. |
| `node --input-type=module` with a fixture assertion | Before T5, exit 1. CastleSiege had `tabIndex = -1` instead of 0. After the change, exit 0. All nine regions had `tabIndex = 0` in order. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/src/gestures.ts site/src/main.ts site/src/site.css site/src/windows.ts` | Exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/src/gestures.ts site/src/main.ts site/src/site.css site/src/windows.ts tests/site-e2e/camera.spec.ts tests/site-e2e/keyboard.spec.ts tests/site-e2e/windows.spec.ts` | Exit 0 twice. |
| `node node_modules/typescript/bin/tsc --noEmit` | First two runs passed. The pen test then failed at `tests/site-e2e/windows.spec.ts(204,33)` with TS2322, `Type 'void' is not assignable to type 'never'.` After I declared the test callback's return type, the final run passed. |
| `npm.cmd run lint` | Exit 0 twice. ESLint and Prettier passed, including the final changes. |
| `npx.cmd vitest run tests/unit/site` | Exit 1. Vitest could not load the root config. No tests ran. |
| `npm.cmd run site:build` | Exit 1. Fixture page generation and TypeScript passed. Vite could not load the site config. The email scan and production size check did not run. |
| `npm.cmd run site:e2e` | Exit 1. The server build failed at the same Vite step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No T3, T4 or T5 browser tests ran. |
| `npm.cmd run site:e2e -- --list` | Exit 0. First 132 cases, then 136 after the pen test. Four Chromium profiles and four files, before profile skips. |
| `npm.cmd run site:e2e:all -- --list` | Exit 0. Listed 204 cases in four files across six projects. Discovery only. |
| `node --input-type=module` with inline jsdom checks | Two runs exited 1 on programmatic focus after pointer input. The diagnostic run showed `:focus-visible` was false. I limited the exception to an active press. Both the corrected run and the additional edge and focus checks exited 0. |
| `node --input-type=module` with `node:zlib` and CSS color checks | Exit 0. Source total 10,760 bytes gzip. The lowest source contrast ratio was 4.763:1. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. Git ignores the generated fixture page. |

**Observed** — esbuild reported the following directory error in all three blocked commands.
Vitest named the root config. Vite and the Playwright server named the site config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected the retries of the site unit tests, build and e2e run with `Rejected("approval request failed")`.
It gave no further reason. I did not change the sandbox or copy the repo.

**Observed** — Direct checks used the fixture page, jsdom, simulated pointer capture, supplied view sizes and manual frames.
They checked all nine home boxes, mouse, pen, touch, the 15 px limit, a second finger, cancellation, lost capture and blur.
At 20 px depth, 1 second moved the camera 420 px. All four edges and the speed limit passed.
The checks also covered zoom during drag, pan to pinch, reset, keys, focus in all four view sizes and Fit after the distant drag.

**Observed** — Separate gzip sizes were 1,870 bytes for `main.ts`, 870 for `camera.ts`, 2,447 for `gestures.ts`,
1,759 for `windows.ts`, 361 for `email.ts` and 3,453 for `site.css`.
The source color pairs measured 12.477:1 and 6.984:1 on paper, 11.257:1 and 4.763:1 on the hover fill,
7.831:1 and 6.413:1 on chrome, and 8.831:1 on Notes.

**Unverified** — Go/no-go 2 measures the built JS and CSS against 27,648 bytes (`site/checks.ts:38-100`).
The source total cannot establish a pass. Browser contrast, target sizes, motion, layout counts and T3–T4 regressions need Playwright.
The mock screenshot comparison belongs to T11 (`docs/specs/017-new-sheet/tasks.md:79-85`).
Real Safari, Samsung Internet and 120 Hz remain unverified.

Deviations: The 360 px profile needs a local bar scale to satisfy R9.f while preserving T4's start view. The effective height there is 46 sheet px.

Worked around: None of the sandbox restrictions. The direct checks used the fixture and source modules.

Hindsight: Focus visibility and camera placement need separate checks. Programmatic focus can move without a visible ring.

## Handoff

- **Branch and head** — `spec-017-sheet` at `5eedef1`. No commit or push.
- **Done** — T5 window behavior, styles, tests and this report. Lint, TypeScript, discovery and direct checks passed.
- **Not done** — Lead review, Vitest, production build, gzip gate and browser verification of T3 to T5.
- **Files touched** — `site/build-page.ts`, `site/src/main.ts`, `site/src/gestures.ts`, `site/src/windows.ts`, `site/src/site.css`, `tests/site-e2e/camera.spec.ts`, `tests/site-e2e/windows.spec.ts`, `tests/site-e2e/keyboard.spec.ts`, `docs/specs/017-new-sheet/build-T5.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and site e2e suite. Record the production gzip total and browser results before checking T5.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T5 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 20 tests |
| Full unit suite | `npx vitest run` | 15 failed, 984 passed, 1 skipped. The same three old files as in T1 to T4. No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 7,119 bytes gzip (limit 27 KiB) |
| e2e, first run | `npm run site:e2e` | 105 passed, 27 skipped, 4 failed: two touch tests in `windows.spec.ts` on the 390 and 360 phone projects. Deterministic with one worker |
| e2e, after the lead's test fixes | `npm run site:e2e` | 109 passed, 27 skipped. The skips are by project (mouse-only or touch-only cases, desktop-only CDP metrics) |
| Look | `site:preview`, 390 × 844 start view | The touch bar is 44 sheet px with a 44 px ⌂. The still shrinks a little (`object-fit: contain`) to keep the footer in the window |

**The two failures were test timing, not site defects.** The lead replayed each touch sequence in Chromium over CDP
with a log of the pointer events (a scratch script, not in the repo):

1. "A second finger cannot pinch a drag": after the second `touchMove`, the window was at +30 px when the test read
   it, and at +90 px one frame later. Chrome delivers touch moves at the start of the next frame, so the test's
   `requestAnimationFrame` ran before the site's frame. The drag itself is right. Fix: the test's touch helper waits
   one frame after each touch event (`tests/site-e2e/windows.spec.ts`, `touches`).
2. "Movement on a bar button drags ...": after a fast touch drag that starts on ⌂, the next tap on ⌂ gave
   `pointerdown` and `pointerup` but no `click`. A second tap clicked. After a slow drag that stops before the
   finger lifts, the first tap clicked. A fresh tap with no drag before it clicked. So Chrome drops the first tap
   after a fast release (**inferred**: its tap suppression after a fling). Fix: the test's touch press-and-move
   moves in three steps and waits 200 ms before it lifts, as a person does.

**Open for T11 (phone):** check on the S22+ whether the first tap after a fast window drag or a flick works
(R13.d). If Chrome on the phone drops it too, a later spec can decide whether the site should act on the tap
itself.

Review of the code: the drag writes the window `translate` in the frame loop, reads no layout during a drag, and
moves the camera in the 56 px edge zone at 21 px/s per px of depth (`site/src/windows.ts:22-26,108-123`). Front is
by `z-index` (`windows.ts:41-43`). A focus fits the window into the free view from the data, not by measuring
(`windows.ts:45-62`). A press on a button or a link becomes a pan or a drag after 15 px, and its click is then
cancelled (`site/src/gestures.ts`). Each window is now a tab stop (`tabindex="0"`, `site/build-page.ts`), so
Alt + arrows and Home work on a window with no controls. The builder's deviation is accepted: at the 360 px start
zoom (0.53) a 44 sheet px bar is 23.3 CSS px, under R9.f's 24 px, so the bar scales to 46 sheet px there
(`site/src/main.ts`, `measure`).
