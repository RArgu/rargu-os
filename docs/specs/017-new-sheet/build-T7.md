# 017 T7 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `a89e0cc` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct Node checks passed. The sandbox stopped esbuild in Vitest, Vite and the Playwright server.

**Unverified** — The production gzip total and the T3 to T7 browser results need the lead's run. T7 stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,50-55`.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R13.g | `site/src/gestures.ts:27-36` defines the pure `isTap` function. Both limits are exclusive. `tests/unit/site/tap.test.ts:5-14` covers six cases, including 15 and 16 px, and 300 and 301 ms. |
| R13.a–c | `site/src/main.ts:174-176` passes the live areas to the gesture handler. `site/src/live.ts:14-42,58-84` adds covers and Done buttons at startup on coarse pointers only. It keeps covered content inert and listens for Esc in the sheet and same-origin frames. |
| R13.b, R15.a | `site/src/live.ts:44-56` deactivates the previous window. It uses the current window coordinates and the free width. The fit is immediate at up to 100% zoom, including under reduced motion. |
| R13.a–f | `site/src/gestures.ts:68-137,140-203` keeps the existing capture, pinch, drag and release paths. Movement at 15 px includes the full distance. A paper tap leaves the active window. Controls retain native clicks. The time limit applies to touch and pen. |
| R13 rules 3 and 5 | `site/src/live.ts:4-12`, `site/src/gestures.ts:79-80,187-193,205-255,287-292` and `site/src/windows.ts:107-112` leave in-page app input to the app. Safari gesture events also use the iframe rule during a pinch. |
| R13, R17 | `site/src/site.css:144-176,319-326` keeps the cover inside the live area, styles its label and Done, and blocks iframe input while inactive or during a sheet gesture. |
| R13.a–c | `tests/site-e2e/touch.spec.ts:24-80,82-162` adds a counter in a local `srcdoc` iframe and a second window with a canvas before startup. Tests check the 100 px pan, first and second taps, width fit, 100% cap, switching and all three exits. |
| R13.d–f | `tests/site-e2e/touch.spec.ts:164-245` checks Home, a link, a 30 px move, the pinch midpoint, a second finger during drag and cancellation of all three gestures. The helper waits a frame per event and pauses 200 ms before release or cancel. |
| R20 | `site/README.md:1-25` describes the markup, input rules and restrictions for specs 018 and 019. No shipped window has a live area. |

**Derived** — R13.b specifies width. The fit centers the window horizontally and keeps the 16 px top gap from the phone start view (`site/src/camera.ts:58-63`). A tall window can extend below the view. The cover comes before the app in tab order.

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. `npm.cmd --version` returned `11.12.1`.
I set `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` for the checks.
The Playwright server also uses the fixture (`playwright.site.config.ts:12-20`).

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `a89e0cc`. Git warned that it could not read the global ignore file. The head did not change. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat` | Read the rules, spec, reports, references, source, tests and changes. |
| `node --input-type=module -e` with tap assertions | Before T7, exit 1. The module did not export `isTap`. Node also reported `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file src\win\async.c, line 76`. After implementation the assertions passed. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/gestures.ts site/src/main.ts site/src/site.css site/src/live.ts site/src/windows.ts tests/unit/site/tap.test.ts tests/site-e2e/touch.spec.ts` | Exit 0 twice. The last run changed no files. |
| `npm.cmd run lint` | First run exited 1. ESLint reported `no-inner-declarations` at `site/src/live.ts:39:5,44:5`. I changed the two declarations to arrow functions. Both later runs exited 0, including Prettier. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice, including the final files. |
| `npx.cmd vitest run tests/unit/site` | Exit 1. Vitest failed to load the root config. No tests ran. |
| `npm.cmd run site:build` | Exit 1. Fixture page generation and TypeScript passed. Vite failed to load the site config. The email scan and size check did not run. |
| `npm.cmd run site:e2e` | Exit 1. The server build failed at the same Vite step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `npm.cmd run site:e2e -- --list` | Exit 0. Playwright listed 208 cases across seven files in four Chromium projects before profile skips. Discovery only. |
| `node --input-type=module` with inline jsdom assertions | Exit 0 twice at the four sizes below. |
| `node --input-type=module` with `node:zlib` and `gzipSync` | Exit 0. The nine source files totaled 15,803 bytes gzip. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. Git ignores the generated fixture page. |

**Observed** — All three blocked commands reported the directory error below. Vitest named the root config. Vite and the Playwright server named the site config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected the unit test, build and e2e retries with `Rejected("approval request failed")`.
It gave no further reason. I did not change the sandbox or copy the repo.

**Observed** — The direct checks used the fixture page, simulated pointer capture and supplied dimensions.
They used coarse pointers at 360 × 640, 390 × 844 and 900 × 800, and a mouse at 1280 × 800.
They checked tap limits, link clicks, the 100 px pan, width fit, switching, paper, Done and Esc inside and outside the iframe.
They also checked inline app input and a fresh pan after release, cancellation and lost capture for pan, pinch and drag.
The checks made `getBoundingClientRect` throw during interaction.

**Observed** — Separate source gzip sizes in bytes were 2,274 for `main.ts`, 870 for `camera.ts`, 2,828 for `gestures.ts` and 1,046 for `live.ts`.
The rest were 2,094 for `windows.ts`, 872 for `panel.ts`, 1,547 for `minimap.ts`, 361 for `email.ts` and 3,911 for `site.css`.

**Unverified** — Go/no-go 2 requires the built JS and CSS total against 27,648 bytes (`site/checks.ts:38-100`).
The source measurement cannot establish a pass. Native touch delivery, focus, colors and T3 to T6 regressions need browser checks.
The S22+ and mock comparison belong to T11 (`docs/specs/017-new-sheet/tasks.md:71-85`).
Real Safari, Samsung Internet and 120 Hz remain unverified.

Deviations: None. The tap rule is in `gestures.ts`. Expand stays with T8.

Worked around: No sandbox restrictions. The direct checks used the fixture and source modules.

Hindsight: Esc in a focused iframe needs a listener in that document. The phone test presses Esc after the second tap reaches the iframe.

## Handoff

- **Branch and head** — `spec-017-sheet` at `a89e0cc`. No commit or push.
- **Done** — T7 implementation, guide, tests and report. Lint, TypeScript, discovery and direct checks passed.
- **Not done** — Lead review, Vitest, the production build, the gzip gate and T3 to T7 browser verification.
- **Files touched** — `site/src/gestures.ts`, `site/src/live.ts`, `site/src/main.ts`, `site/src/windows.ts`, `site/src/site.css`, `site/README.md`, `tests/unit/site/tap.test.ts`, `tests/site-e2e/touch.spec.ts`, `docs/specs/017-new-sheet/build-T7.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and site e2e suite. Record the production gzip total and results before checking T7.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T7 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 26 tests in 5 files (with `tap.test.ts`) |
| Full unit suite | `npx vitest run` | The same three old failing files as in T1 to T6. No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 9,573 bytes gzip (limit 27 KiB) |
| e2e | `npm run site:e2e` | 163 passed, 45 skipped, on the first run. The skips are by project (the touch tests run on the phone projects) |

Review of the code: the tap rule is a pure function with exclusive limits, 15 px and 300 ms
(`site/src/gestures.ts:27-36`). A live area gets a "Tap to use" cover only on `(pointer: coarse)`; its content is
`inert` until a tap on the cover (`site/src/live.ts:14-76`). A tap fits the window's width at up to 100%
(`live.ts:44-56`). Done, Esc (also inside a same-origin iframe) and a tap on the paper restore the cover
(`live.ts:19-26,67-73`, `gestures.ts`). Events from inside an active live area are left to the app (`inApp`). No
live area exists in 017, so the tests add one with `addInitScript`; the cover's look is not checked here.

**Lead change.** `site/README.md` said "Do not ... make external requests". `AGENTS.md` asks first for a new network
call (G-net); it does not ban one. The line now says that a network request from an app needs the owner's OK in
its spec.
