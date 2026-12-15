# 018 T1 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `0b2ff3e` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, fixture assertions and Playwright discovery passed on the final files. See the command results below.

**Unverified** — Claude runs the build, unit tests and browser tests under `docs/specs/018-live-demos/tasks.md:3-10,19-27`.
The production size limit is 27,648 bytes gzip (`site/checks.ts:38-93`). T1 stays unchecked.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Code |
| --- | --- |
| R1, R3 | `site/build-page.ts:166-244,258-279` writes five templates after the stills. They include the names, descriptions, controls and live footer fields. The footers keep the 017 values before mount. InstaCAD has no video source or poster attribute. Its data attributes use the T4 path under `/media/`. |
| R1, R9 | `site/build-page.ts:265-277` puts the project links before the bars that contain Pause and Replay in DOM order. `site/src/site.css:249-257` puts those bars at the top visually. This also puts Home and Expand after the links in those two windows. |
| R3 | `site/src/site.css:425-466` keeps the picture in layout and hides it when the demo is ready. The demo body, loading message and Retry occupy the same box. |
| R3, R8 | `site/src/demos/index.ts:5-51,53-107` registers a window by ID when its template has both `data-js` and `data-css`. It checks the origin, loads both files and awaits `mount(area, ctx)`. The area is the template's root inside `.demo-area`. The context supplies `stop`. Retry replaces the stylesheet and imports a fresh module with the same retry number. |
| R3, R4, R6, R9 | `site/src/demos/index.ts:109-171` handles first focus, activation after load, positive overlap, tab visibility and popover toggles. The frame calls `show` on readiness and changes of Seen. It handles toggles from all windows, including windows without demos. |
| R4, R9 | `site/src/main.ts:100-134,166-188,218-224,238-247` checks visibility on movement and resize. It queues a new measurement for the affected controls. A stationary frame refreshes the cache after input and glide end. Restore lets the sheet measure the controls in sheet coordinates again. |

**Observed** — The static labels follow `scripts/sheet-content.ts:294-375,441-445` and `src/sheet/demos/pentimento.ts:73-80`.
I checked the Insider summary and four trades against the market from seed 7 (`src/sheet/demos/insider-data.ts:9-16,51-98`).
T2 to T4 can use the ported data modules for the names, labels and seeded values.

**Derived** — T1 needs no change to `tests/site-e2e/requests.spec.ts:12-44`.
The generated page supplies no demo URLs yet. Only the frame tests register URLs.
The test module, its styles and the registration script stay in the tests. Visitor code has no test flag or test hook.

## Tests

**Observed** in the source files below. **Unverified** in browsers.

| Requirement | Test |
| --- | --- |
| Test demo | `tests/site-e2e/demos-frame.spec.ts:5-102` serves a same-origin module and CSS through Playwright. It records mount count, show history, frame ticks and button presses. Tests can hold the JS response and the first draw separately. |
| R3.a, R3.b | `tests/site-e2e/demos-frame.spec.ts:104-193` checks requests against the end of load and the exact Near boundary. It checks the still, loading message, height, footer position and control bounds through the first draw. |
| R3.c | `tests/site-e2e/demos-frame.spec.ts:195-236` fails JS and CSS separately with HTTP 503. Both cases check the still, error, Retry, fresh URLs, applied CSS, one link and one mount. |
| R4.a, R4.b | `tests/site-e2e/demos-frame.spec.ts:238-351` checks the first frame outside the view, retained ticks and simulated tab visibility. It counts layout reads during a two-second pan while Castle Wars ticks and Insider becomes ready. Both are test modules. |
| 017 R7.a | `tests/site-e2e/layout-reads.ts:1-47` contains the existing layout counter. `tests/site-e2e/camera.spec.ts:3,397,477` and `tests/site-e2e/demos-frame.spec.ts:3,321` share it. |
| R6.a | `tests/site-e2e/demos-frame.spec.ts:353-409` checks two running demos, canvas identity, pause and resume. It also pauses the opening View Transition and presses Restore. |
| R9.a | `tests/site-e2e/demos-frame.spec.ts:411-479` checks Tab while the chunk waits, focus after readiness, camera reveal and Enter. A second case moves the new button toward the minimap with Alt + Down. |

## Commands and results

**Observed** — `node --version` returned `v24.15.0`.
For page generation in memory I set `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'`.
For the project checks I also set `$env:npm_config_offline = 'true'`.

| Command | Result |
| --- | --- |
| `git status --short --branch --untracked-files=all`, `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-018-demos` at `0b2ff3e`, two commits ahead of `origin/main`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `Test-Path`, `git diff`, `git diff --stat` | Read the instructions, specs, source, tests and changes. PowerShell could not find `rg`. One optional template lookup with a wildcard failed. I used the prior T6 report for the handoff format. |
| `node --input-type=module` with inline jsdom assertions on `buildPage()` | Before T1, exit 1 with `0 !== 5` templates. After T1, exit 0 with 5 templates, 9 stills first, 18 bar buttons, resolved descriptions, no live areas or media sources. |
| `node --input-type=module -e` with `insiderMarket(SEED)` and `flagged` | Exit 0. Prices at hours 0, 117, 123 and 159 were 21, 23, 84 and 88 cents. Four trades matched. |
| `node --input-type=module` with inline source comparisons | Exit 0. Video transcript, column labels, chart description, flagged trades, animation controls and sketch footer matched. The generated HTML had no registered URLs. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/src/demos/index.ts site/src/main.ts site/src/site.css tests/site-e2e/camera.spec.ts tests/site-e2e/demos-frame.spec.ts tests/site-e2e/layout-reads.ts` | Exit 0 on all three runs. |
| `npm.cmd run lint` | First exit 1. ESLint reported two `no-inner-declarations` errors in `site/src/demos/index.ts`. After the fix, exit 0 twice. Prettier reported `All matched files use Prettier code style!`. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 on all three runs. No diagnostics. |
| `npm.cmd run site:e2e -- demos-frame.spec.ts --list` | Exit 0. First 36 cases, then 40 cases in one file after the cache test. Discovery only. |
| `npm.cmd run site:e2e:all -- demos-frame.spec.ts --list` | Exit 0. 60 cases in one file before profile skips. Discovery only. |
| `node --input-type=module -e` with `node:zlib` and `gzipSync` | Exit 0. The separate runtime sources in `site/src/`, excluding build-only `layout.ts`, totaled 22,245 bytes gzip initially and 22,306 on the final run. |
| `git diff --check` | Exit 0. |

**Unverified** — The source sum is a diagnostic. Only the production build and request audit establish the size result.
I left `npm test`, `npm run site:build`, browser execution and the live-site regression suite to Claude as assigned.
The builder sandbox blocks esbuild under `docs/specs/018-live-demos/tasks.md:5-8`.

Deviations: I extracted the 017 layout counter into a shared test helper. The camera tests keep the same counter and assertions.

Worked around: None of the sandbox restrictions. I used the email fixture for all in-memory page checks.

Hindsight: The still can size the demo even while hidden. A delayed first draw tests this separately from a delayed import.

## Handoff

- **Branch and head** — `spec-018-demos` at `0b2ff3e`. No commit or push.
- **Done** — T1 markup, frame, test module, tests and builder checks. The visitor page keeps the stills.
- **Not done** — Lead review, Vitest, production build, gzip gate and browser verification. T2 to T4 supply the real modules and their asset URLs.
- **Files touched** — `site/build-page.ts`, `site/src/demos/index.ts`, `site/src/main.ts`, `site/src/site.css`, `tests/site-e2e/camera.spec.ts`, `tests/site-e2e/demos-frame.spec.ts`, `tests/site-e2e/layout-reads.ts`, `docs/specs/018-live-demos/build-T1.md`.
- **Next step** — Claude reviews the diff and runs `npm run lint`, `npm test`, `npm run site:build` and `npm run site:e2e`. Record the results before checking T1.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Whole diff read. One change by the lead: Astra put the project links before the bar in the Crawler and
Insider windows (and a CSS `order` rule to show the bar on top) to reach R9's Tab order. That changes today's
reading order (Pause and Replay sit in the bar after the title, `scripts/sheet-content.ts:442`). R9's "after the
window's links" means controls in the demo area. The lead restored `${header}${details}` in `site/build-page.ts:275`
and removed the `order` rule from `site/src/site.css`.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 41 passed |
| Build and size | fixture `site:build` | Pass, 12,692 bytes gzip (limit 27 KiB) |
| Site e2e | `npm run site:e2e` | 283 passed, 0 failed |

Note for T2: no real demo is registered yet. `.demo-area > template` needs `data-js` and `data-css` with the built
URLs of each demo's entry; T2 decides how the build emits them (for example extra Rollup inputs with stable names
that `build-page.ts` writes into the template).
