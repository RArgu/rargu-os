# 018 T5 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `e76aa25` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, the fixture checks and Playwright discovery passed on the final changes.
Only the tests and this report changed. The work remains uncommitted.

**Unverified** — T5 stays unchecked. Claude runs the fresh build and browser suites under `docs/specs/018-live-demos/tasks.md:3-10,46-50`.
The browser measurements for all three gates are pending.

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff`. The paths in this table are under `tests/site-e2e/`.

| Requirement | Test and method |
| --- | --- |
| Shared setup | `demo-steps.ts:5-53` lists the five buttons and shares the paused clock setup. `holdDemoScripts` delays the selected JS requests with `page.route` and lets the stylesheets load. |
| R8.a, Go/no-go 1 | `requests.spec.ts:8-80,83-127,174-177` checks the start boxes against Near and waits for each near demo. It records the request count before the first drag. Node runs `gzipSync` on each decoded JS and CSS response body requested before that boundary. Duplicate transfers count separately. The limit is 27,648 bytes. |
| R8.a during use | `requests.spec.ts:51-75,129-173,178-268` retains the 017 gestures and uses every demo. It checks each GET against the origin, asset path and resource type. It checks the poster and absence of video sources before Run. A capture listener marks the Run click. Every MP4 or WebM request must follow it. Playback must start. |
| R5.a, R5.b | `demos-touch.spec.ts:12-132` checks all five windows at 390 × 844. It checks the absence of live areas, covers and Done. A real touch cancel must release the gesture and leave the demo unchanged. The next tap must deliver one click and change the demo state. |
| R5.a movement | `demos-touch.spec.ts:134-204` waits for the pointer move. It measures 40 px before release can start a glide. Body buttons pan the sheet. Pause and Replay drag their windows. The mouse cases check that neither the camera nor the window moves. No move may activate a button. |
| R9.a | `demos-touch.spec.ts:206-286` pans far on `DOMContentLoaded`. Tab enters from the preceding window while the target script waits. Release preserves focus. The test pans away again and checks that Tab reveals the new control. The button must be uncovered, act on Enter and keep focus. |
| Go/no-go 2 | `speed.spec.ts:7-46,48-128` keeps the cold Fast 4G case with 4× CPU slowdown and no cache. It checks LCP below 1,500 ms, CLS zero and press to paint below 100 ms. The second case holds Castle Wars, Crawler and Insider through the tap. It checks the same press limit with InstaCAD still loading, then releases the scripts and checks readiness. |
| R4.b, Go/no-go 3 | `demos-perf.spec.ts:6-14,72-167` pans 180 CSS px in two seconds on headless Chromium at 390 × 844 and 4× CPU slowdown. The pan uses the real frame clock. It checks Crawler pages, Castle Wars draws and the Insider hour. It rejects buffered long tasks over 50 ms that overlap the pan, and any script layout read counted by `layout-reads.ts:4-47`. |
| Diagnostics | `demos-perf.spec.ts:16-70,103-124,153-155` limits the trace to the renderer and pan markers. It prints dropped frames that affect smoothness, total Paint and RasterTask times in ms, and the demo changes. It flags missing samples or trace loss. No frame or paint threshold applies. |

**Observed** — The T1 lead restored the reading order in `docs/specs/018-live-demos/build-T1.md:91-97`.
The bar precedes the links (`site/build-page.ts:272-282`). Pause and Replay come before Home.
The demo body follows the links. Pentimento's command log comes before Run (`site/build-page.ts:195-201`).
The tests follow that order. WebKit skips links on Tab, as in `tests/site-e2e/keyboard.spec.ts:50-54`.

**Derived** — The wheel pan has no pointerdown. The trace reader uses the dropped-frame condition in `scripts/measure.ts:81-87`.
The full `scoreTrace` requires a press and pointer move for a pan (`scripts/measure.ts:53-67`).

## Commands and results

**Observed** — `node --version` returned `v24.15.0`.
I set `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'` and `$env:npm_config_offline = 'true'` for the project checks.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-018-demos` at `e76aa25`, ten commits ahead of `origin/main`. Git warned about permission to read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat`, `git diff --ignore-all-space` | Read the instructions, reports, source, tests and changes. Two initial lookups missed the lint config and measure tests. I found `.eslintrc.cjs` and `tests/unit/site/measure.test.ts`. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/demo-steps.ts tests/site-e2e/demos-touch.spec.ts tests/site-e2e/demos-perf.spec.ts tests/site-e2e/requests.spec.ts tests/site-e2e/speed.spec.ts` | Exit 0 on all four runs. |
| `node node_modules/typescript/bin/tsc --noEmit` | First exit 1, TS2352 at `demos-perf.spec.ts:52` for the CDP payload. Two passes followed. A later run exited 1, TS2352 at `requests.spec.ts:246` for the click marker. After both type fixes, final exit 0 with no diagnostics. |
| `npm.cmd run lint` | Exit 0 on four runs. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `npm.cmd run site:e2e:all -- requests.spec.ts speed.spec.ts demos-touch.spec.ts demos-perf.spec.ts --list` | Exit 0. Listed 812 tests in 19 files including project dependencies. |
| `npm.cmd run site:e2e:all -- requests.spec.ts speed.spec.ts demos-touch.spec.ts demos-perf.spec.ts --list --no-deps` | Exit 0 on three runs. Listed 116 tests in four files before profile skips. Discovery only. |
| `node --input-type=module` with inline jsdom, `buildPage()`, `LAYOUT`, `startView`, `toScreen` and `gzipSync` | Exit 0. All five selectors and template positions matched. The 390 px model showed Crawler initially and all three near demos after 180 px of travel. See the disk totals below. |
| `git diff --check`, `git diff --exit-code -- site src scripts` | Exit 0. No tracked whitespace errors or changes to site code, live code or scripts. |

**Observed** — The 13 existing JS and CSS files in `dist-site/assets/` totaled 23,535 bytes gzip.
The fixture used a 190 px desktop left inset and an assumed 80 px phone top inset.
The selected files for the 1280 px start totaled 21,871 bytes.
The selected files for 761, 390 and 360 px totaled 19,708 bytes each.

**Unverified** — Those disk totals use an existing build and modeled start boxes. Only the fresh browser audit establishes Go/no-go 1.
The lead still needs to record the actual byte totals, LCP, CLS, both press times, demo changes, layout reads and long tasks.
Also record the dropped frames, Paint and RasterTask times from the console.

Deviations: I extended the existing `demo-steps.ts` helper for the shared selectors, clock and delayed requests. I kept the T1 lead's bar order.

Worked around: None of the sandbox restrictions. The request test uses CDP event timestamps for the hold before release in place of fixed sleeps.

Hindsight: The initial request count already existed. The old gzip sum included scripts and styles loaded after that count.

## Handoff

- **Branch and head** — `spec-018-demos` at `e76aa25`. No commit, push or deploy.
- **Done** — T5 test changes, builder checks and this report.
- **Not done** — Lead review, fresh build, browser execution and measured gate results. The builder sandbox blocks esbuild (`tasks.md:5-8`).
- **Files touched** — `tests/site-e2e/demo-steps.ts`, `tests/site-e2e/{requests,speed,demos-touch,demos-perf}.spec.ts`, `docs/specs/018-live-demos/build-T5.md`.
- **Next step** — Claude reviews the diff and new files. Run `npm run site:e2e` and `npm run site:e2e:all`. Record the results before checking T5.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Diff read: the request audit (pre-input JS and CSS in the browser), touch and keyboard checks with the
real demos, the speed test with demo chunks held, and the throttled pan.

First full run: 615 passed, 2 failed, both under the parallel load of the full suite; both passed 3 of 3 runs alone:
- `demos-perf.spec.ts` (Go/no-go 3): one Long Task of 54 ms at 166 ms, with the other Chromium tests running in
  parallel. **Lead change:** the throttled pan runs in its own project `chromium-perf` after `chromium-speed`
  (`playwright.site.config.ts`), as 017 isolates its speed test.
- `windows.spec.ts:73` (017 R7.b, at most 5 layouts in a 64-move drag): 7. The drag takes longer under load, so the
  running demos (Crawler rows, Insider label) add layouts that belong to the demos, not the drag. **Lead change:** the
  test holds the demo chunks (`page.route`), so it measures the sheet's drag as 017 meant.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Build and size | fixture `site:build` | Pass; static JS and CSS 12,805 bytes gzip |
| R8.a in the browser | `requests.spec.ts` | Pre-input JS and CSS with near demos: 21,871 bytes gzip at 1280 × 800, 19,708 at 390 × 844 (limit 27 KiB) |
| Go/no-go 2 | `speed.spec.ts` | Pass; with demo chunks loading: LCP 1,036 ms, CLS 0, project press 40 ms |
| Go/no-go 3 | `demos-perf.spec.ts` (390 × 844, CPU 4×) | Pass: 2 s pan, 180 px, Castle Wars 4 draws, Crawler 8 pages, Insider advanced; 0 layout reads; 0 Long Tasks |
| Diagnostics (not the gate) | same test, Chrome trace | Dropped frames 1; Paint 173-199 ms; RasterTask 1,651-1,737 ms over the 2 s pan (3 runs) |
| Site e2e | `npm run site:e2e`, twice after the changes | 619 passed, 0 failed, both runs |

Approach 5 (a layer per running demo) is not decided here: the raster time is large in headless Chromium, but its
raster runs in software and a no-demo baseline could not be measured with this test's `pan()` (it needs the demos).
Headless desktop raster does not predict the phone (017 `build-T11-phone-fix.md` round 8). The S22+ run in spec 020
measures it; if pans drop frames there with demos running, the per-demo layer is the first thing to try.

Note: a site e2e run on Windows can leave its `vite preview` process on port 4174; stop it by PID before the next run.
