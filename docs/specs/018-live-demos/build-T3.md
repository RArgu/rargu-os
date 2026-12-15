# 018 T3 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `2697c6c` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, the Node fixture checks and Playwright discovery passed on the final files.
The work remains uncommitted on `spec-018-demos`.

**Unverified** — Browser behavior, screenshots, production output and size. Claude runs the checks under `docs/specs/018-live-demos/tasks.md:3-10,35-39`.
T3 stays unchecked. I found no need to change the approved appearance of either demo. T7 covers the comparison with today's site.

## Changes

**Observed** with `Get-Content`, `Select-String`, `Get-FileHash` and `git diff`.

| Requirement | Code |
| --- | --- |
| R1, R3 | `site/demo-entries.ts:2-8` registers Pentimento and Crawler. Each uses the separate JS and CSS inputs and manifest links from T2. The T1 templates in `site/build-page.ts:195-202,216-225` supply both bodies, the footers and Pause. |
| R1, R4 | `site/src/demos/pentimento.ts:4-56,58-90` keeps the sample, prompt, four commands and layer order. Each new Run cancels the previous timer. The browser clamps a write to the log's scroll position. No tick reads the log height or canvas layout. |
| R3, R4 | `site/src/demos/pentimento.ts:92-157` keeps the next command and the milliseconds left in the 550 ms interval. A resize supplies the canvas width through `ResizeObserver`. The draw uses bitmap dimensions and fixed sample colors. Mount waits for the local font and draws before it resolves. Unmount stops the timer, observer and listeners. |
| R4, R6, R7 | `site/src/demos/pentimento.css:15-33,45-56,67-120` keeps a 2:1 canvas, lets it shrink in a wide popover and pauses the layer animation while unseen. Reduced motion disables the animation. The change listener completes even a suspended run. |
| R1, R4, R7 | `site/src/demos/crawler-data.ts:14-145` retains the seeded stream. `site/src/demos/crawler.ts:5-75,77-125` draws ten initial steps and streams every 700 ms while seen. Pause survives visibility changes. Reduced motion fills all four columns and stops the timer. |
| R1, R5 | `site/src/demos/crawler.ts:87-110` binds Pause before the frame moves that button to the bar (`site/src/demos/index.ts:76-84`). Its icon and accessible name follow the action. `site/src/gestures.ts:123-135` cancels mouse moves from Pause. Touch still follows the bar rule. Neither demo handles pointer events. |
| R1, R7 | `site/src/demos/crawler.css:1-37` imports the Crawler styles from `site/src/demos/demos.css:1-33`. These keep the list height, theme colors and strike-through. The sheet already styles the footers. |

**Derived** — The T4 Insider entry needs its own rules from `src/sheet/demos/demos.css:39-58`.
Only Crawler's portion loads with Crawler. The mouse rule for Replay and its test belong to T4 (`tasks.md:40-45`).

## Tests

**Observed** in the test sources. **Unverified** in browsers.
The table maps the old files under `tests/e2e/` to the new files under `tests/site-e2e/`.

| Old case | New case and coverage |
| --- | --- |
| `pentimento.spec.ts:67,91,102,120` | `pentimento.spec.ts:21-85` checks every command boundary, layers, status, restart during extract, five lines without scroll, notice and footer. The phone profiles use a tap. |
| `pentimento.spec.ts:137,155,170`, `castlewars.spec.ts:444` | `pentimento.spec.ts:87-151` checks canvas pixels, name, resolution, both themes, Enter, Space, focus and a canceled mouse drag. |
| `pentimento.spec.ts:184`, `wip-motion.spec.ts:215,243` | `pentimento.spec.ts:219-241` checks reduced motion at load, during a run and while hidden. The final state appears without another clock step or CSS animation. |
| New R4.a, R4.b, R6 | `pentimento.spec.ts:153-217` checks a pan and simulated hidden tab 200 ms into extract. It checks the last millisecond before the next command, a pan with three commands and the same canvas and log through Expand and Restore. |
| `crawler.spec.ts:236,247,267,323` | `crawler.spec.ts:14-133` counts pages and relevant results independently for 66 steps. It checks all percentages, the cap of 14 rows, 178 px lists, the notice and footer at 1440 × 900 and 390 × 844. |
| `crawler.spec.ts:299,373,396,412,433`, `data-demos.spec.ts:307` | `crawler.spec.ts:135-242` checks Pause, Resume, no data fetch, the same rows across a pan or hidden tab, keyboard focus and mouse cancellation. R4.b checks two stream steps during a pan. |
| `compact-demos.spec.ts:277,292`, `readme-expand.spec.ts:118` | `crawler.spec.ts:137-168,244-319` checks direct taps, touch cancellation, the next bar drag, list and button identity, the stream and visitor Pause through expansion. |
| `crawler.spec.ts:463,480`, `data-demos.spec.ts:215,259,419` | `crawler.spec.ts:321-404` checks reduced motion at load, while streaming and while paused, return to motion, light and dark colors, and the no-JS still. |

**Observed** — `tests/site-e2e/demo-steps.ts:5-56,59-97` uses a paused Playwright clock, readiness, focus, viewport and popover events.
The two-second pans use the 017 R7.a counter in `tests/site-e2e/layout-reads.ts:4-47`. Both assert movement and a change in the named demo.
Neither case needs a far start. The tests pan out only after the demo runs.

**Derived** — Four existing checks assumed the previous controls or requests.

- `tests/site-e2e/demos-frame.spec.ts:419-423` starts Tab at Run, now the last control before InstaCAD.
- `tests/site-e2e/icons.spec.ts:20` checks the empty text of Home and Expand. Pause has a text icon.
- `tests/site-e2e/keyboard.spec.ts:25-34,102-111` fits the sheet before counting controls. It includes the focusable log and checks both Pentimento outlines against the window fill.
- `tests/site-e2e/requests.spec.ts:8-13,37-56,178-182` permits the two registered Pentimento URLs and the existing 600-weight canvas font after input. Origin, file, type and gzip checks remain.

### Old assertions dropped or replaced

- **Derived** — The static Crawler columns and JavaScript warning in `crawler.spec.ts:478-490` conflict with the 018 R3 still fallback. The new test checks the picture, description, footer and absence of Pause.
- **Derived** — The page-wide timer counts in `wip-motion.spec.ts` include other demos. The tests check exact commands, retained row nodes, seeded totals and each step's displayed rows. The Node check also counts pending timers.
- **Derived** — The two-pointer ownership cases in `compact-demos.spec.ts:99,253,292` relied on `ownPresses`. The sheet owns gestures under 018 R5. T3 checks direct taps, cancellation and the bar drag. T5 covers the full gesture matrix.
- **Derived** — `data-demos.spec.ts:307` used the old output folder and included Insider. T3 checks Crawler data requests. The full request audit belongs to T5. Read tabs, routing, panel navigation and sheet geometry do not test these two demo modules.

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. I used `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'` for the fixture and project checks.
I also set `$env:npm_config_offline = 'true'`.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD`, `git branch --show-current` | Exit 0. Clean start on `spec-018-demos` at `2697c6c`, six commits ahead of `origin/main`. Git warned about access to the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat` | Read instructions, spec, earlier reports, source, tests and pending changes. One optional literal lookup of `.prettierrc*` returned exit 1. The project formatter ran successfully. |
| `Copy-Item`, `Get-FileHash` | Exit 0. The two copies of `crawler-data.ts` have the same SHA-256 hash, `92D0295D9AA99B8A6CC6009AF855610C6036AA5B1ABDC7A23A370A356BA528E9`. |
| `node --input-type=module` with inline jsdom assertions on `buildPage()` | Before registration, exit 1 with `1 !== 3`. After registration, exit 0 with three templates and both URLs on each. Seed 7 gave 25 pages after ten steps and 58 after 24. |
| `node --input-type=module` with the two modules, fixture templates, simulated canvas, resize, motion and clock | Exit 0. Run, restart, exact delay, resize, reduced motion, Pause, visibility, unmount and remount passed. Layout getters threw on access. After 66 more Crawler steps the column totals were 46, 47, 44 and 47. Every displayed percentage and footer matched. |
| `node --input-type=module` with jsdom, `gestures`, `windows` and Crawler | Exit 0. Synthetic mouse cancellation, touch cancellation, 40 px touch drag, tap and mouse click passed. Pointer capture was simulated. |
| `node node_modules/prettier/bin/prettier.cjs --write site/demo-entries.ts site/src/demos/crawler-data.ts site/src/demos/crawler.ts site/src/demos/crawler.css site/src/demos/demos.css site/src/demos/pentimento.ts site/src/demos/pentimento.css tests/site-e2e/demo-steps.ts tests/site-e2e/pentimento.spec.ts tests/site-e2e/crawler.spec.ts tests/site-e2e/demos-frame.spec.ts tests/site-e2e/icons.spec.ts tests/site-e2e/keyboard.spec.ts tests/site-e2e/requests.spec.ts` | Exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/gestures.ts tests/site-e2e/crawler.spec.ts` | Exit 0. |
| `node node_modules/typescript/bin/tsc --noEmit` | First exit 1, TS2551 at `tests/site-e2e/keyboard.spec.ts:26`. The locator type included SVG. After selecting Fit by ID, exit 0 twice with no diagnostics. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `npm.cmd run site:e2e:all -- pentimento.spec.ts crawler.spec.ts --list` | Exit 0 twice. First 162 cases, then 168 cases in two files across six profiles before skips. Discovery only. |
| `git diff --check`, `git diff --exit-code -- src scripts` | Exit 0. No tracked whitespace errors or live-source changes. |

**Unverified** — The builder sandbox blocks esbuild (`tasks.md:5-8`). I left Vitest, Vite, browser execution and the live-site regression checks to Claude.

Deviations: I added a shared test helper and updated the mouse rule and four affected tests described above. No change to the templates or build configuration.

Worked around: None of the sandbox restrictions. No new package, plugin, storage, external request, commit, push or deploy.

Hindsight: The bar action already exists during mount. Its listener stays attached when the frame moves it into the bar.

## Handoff

- **Branch and head** — `spec-018-demos` at `2697c6c`. Changes remain uncommitted.
- **Done** — T3 code, tests, builder checks and this report.
- **Not done** — Lead review, browser tests, production build, size checks and visual comparison. T3 stays unchecked.
- **Files touched** — `site/demo-entries.ts`, `site/src/gestures.ts`, `site/src/demos/{pentimento.ts,pentimento.css,crawler.ts,crawler.css,crawler-data.ts,demos.css}`, `tests/site-e2e/demo-steps.ts`, `tests/site-e2e/{pentimento,crawler,demos-frame,icons,keyboard,requests}.spec.ts`, `docs/specs/018-live-demos/build-T3.md`.
- **Next step** — Claude reviews the diff and new files. Run `npm run site:e2e -- pentimento.spec.ts crawler.spec.ts`, then the full site suite. Record the results before checking T3.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Diff read: Pentimento and Crawler ported with `show`, cached sizes and a local reduced-motion rule;
Crawler's Pause added to the mouse rule in `site/src/gestures.ts`; tests.

First run: `npm run site:e2e` 465 passed, 3 failed: layout-read checks (`camera.spec.ts:387` on 390 and 360,
`castlewars.spec.ts:576` on 761) recorded 5 `getBoundingClientRect` calls during a move. Cause (T1 frame code, not
T3): when a demo became ready, `main.ts` measured the window's control boxes on the first frame with no camera
change and no press. A wheel pan or a pinch has no press, so that frame could fall inside the gesture.

**Lead change:** the pending set in `site/src/main.ts` is gone; a demo that becomes ready only clears its window's
cache, and `controlBox()` in `site/src/windows.ts` measures a missing control box on demand on the keyboard path
(`focusCovered`), never in the frame loop, and not for an expanded window. Simpler than before (no extra frame
state).

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 67 passed |
| Build and size | fixture `site:build` | Pass. Static JS and CSS 12,796 bytes gzip. Pentimento 1.36 + 0.80 kB, Crawler 1.65 + 0.47 kB gzip (JS + CSS) |
| Site e2e | `npm run site:e2e`, twice after the change | 469 passed, 0 failed, both runs |
