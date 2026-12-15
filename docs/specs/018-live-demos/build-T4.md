# 018 T4 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `4ea05a8` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, fixture checks and Playwright discovery passed on the final code. See the commands below.
The work stays uncommitted on `spec-018-demos`.

**Unverified** — Claude runs the build and browser checks under `docs/specs/018-live-demos/tasks.md:3-10,40-45`.
T4 stays unchecked. I found no need for a visible change beyond the approved sheet and loading rules.
T7 compares both windows with today's site in both themes (`tasks.md:55-60,68`).

## Changes

**Observed** with `Get-Content`, `Select-String`, `Get-FileHash` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R1, R3 | `site/demo-entries.ts:2-12` registers Insider and InstaCAD. Both use the templates at `site/build-page.ts:203-215,226-244` and the existing loader at `site/src/demos/index.ts:69-84`. |
| R1, R4 | `site/src/demos/insider-data.ts:9-98` keeps seed 7 and the flag rule. `site/src/demos/insider.ts:12-93` draws the same grid, trades, spike and price line. `site/src/demos/insider.css:1-66` includes the chart and wallet colors from `src/sheet/demos/demos.css:39-58`. |
| R3, R4, R7 | `site/src/demos/insider.ts:95-143,185-214` waits for the font and the first draw. ResizeObserver supplies the content size. A resolution change resets the bitmap. Mount and theme changes read eight color values. The tick uses saved values. |
| R4, R5, R7 | `site/src/demos/insider.ts:144-184,193-197,216-223` preserves the hour while unseen. Replay restarts one 40 ms timer. Reduced motion draws hour 159 and all four flags immediately. Unmount stops the timer and listeners. |
| R5 | `site/src/gestures.ts:123-135` gives Replay the same mouse rule as Pause. The frame moves the bound button into the bar. Touch still uses the sheet rules. Neither module handles pointer events. |
| R1, R4, R7 | `site/src/demos/instacad.ts:16-76,110-163,172-179` keeps the visitor's play choice separate from visibility. A change to reduced motion clears that choice even while hidden. Resume continues at the same time. Unmount releases the sources and listeners. |
| R3, R8 | `site/src/demos/instacad.ts:77-109,165-170` decodes the poster before readiness. Run adds MP4 first and WebM second. The error state offers Try again. `site/public/media/` has the three original files. |
| R1, R6 | `site/src/demos/instacad.css:1-21,38-90` lets the stage shrink under the taller touch bar. The absolute demo body already fills the area. The `[popover]` rules reserve the Run row and keep the short-view scroll fallback. |

**Observed** — The three media files total 730,276 bytes. All three SHA-256 hashes match the originals in `public/sheet/`.
The two copies of `insider-data.ts` also match.

## Tests

**Observed** in the test sources. **Unverified** in browsers.
Old lines refer to `tests/e2e/`. New lines refer to `tests/site-e2e/`.

| Old case | New case and coverage |
| --- | --- |
| `insider.spec.ts:355,541` | `insider.spec.ts:110-155` places the window near but unseen on DOMContentLoaded. The full chart holds until first sight, then starts at zero. |
| `insider.spec.ts:369,425,613,640`, `data-demos.spec.ts:307` | `insider.spec.ts:38-96,156-241` records drawing commands without layout reads. It checks every price and trade, flag timing, Replay after one flag, draw counts, idle state and data requests. |
| `insider.spec.ts:457,666,674,691` | `insider.spec.ts:242-301` checks the summary, bar button, Enter, Space and focus. The 40 px mouse move checks the camera, window and hour. A subsequent click replays. |
| `insider.spec.ts:482,548,590` | `insider.spec.ts:302-378` checks both notices and the footer at 1440 × 900 and 390 × 844. A pan or hidden tab stops drawing and retains the hour and flags. |
| New R4.b, R6 | `insider.spec.ts:379-431` checks 50 draws in a two-second pan with no layout or chart style reads. Expand and Restore keep the canvas, hour and flags. |
| `insider.spec.ts:737,751,777` | `insider.spec.ts:432-524` compares two display scales, dispatches two resolution changes and resizes the chart during a run. |
| `data-demos.spec.ts:215,244,259,419`, `insider.spec.ts:823` | `insider.spec.ts:525-611` checks reduced motion at load, during play and after Replay. It checks light and dark pixels, text colors and the no-JS still. |
| `instacad.spec.ts:57,90,127,301` | `instacad.spec.ts:64-213` checks the project, transcript, layout and request order. A pan on DOMContentLoaded starts far. The poster loads near. Only Run attaches sources. The wide start also checks the poster alone. |
| `instacad.spec.ts:151,179,194` | `instacad.spec.ts:214-275` checks Pause, Resume, end, Run again, Enter, focus and play state across navigation and tab visibility. |
| New R4.b | `instacad.spec.ts:276-311` checks that media time advances during a two-second pan without script layout reads. Both pan tests use `layout-reads.ts:4-47`. |
| `instacad.spec.ts:224,242,281` | `instacad.spec.ts:312-391` checks explicit Run under reduced motion, changes during play and while hidden, Resume without a seek, failed sources, Try again and WebM fallback. |
| `instacad.spec.ts:311,339,266` | `instacad.spec.ts:392-478` checks video identity, time, reload events and controls through Expand and Restore. It checks a second running demo, a short view and no-JS requests. The profiles include 761 × 700 and 390 × 844 (`playwright.site.config.ts:29-35`). |

**Observed** — `tests/site-e2e/demo-steps.ts:5-25,62-100` now accepts Insider.
`tests/site-e2e/keyboard.spec.ts:102-111` checks the Run outline against the window fill.
`tests/site-e2e/page.spec.ts:16-29` checks the exact media list.
`tests/site-e2e/requests.spec.ts:8-23,39-52,179-190` permits the poster and the two new pairs of registered entry URLs.
That test never presses Run. It still rejects video requests.

### Old assertions dropped or replaced

- **Derived** — `insider.spec.ts:823` and `instacad.spec.ts:266` expected the old static list or JavaScript warning. The 018 R3 fallback is the still. The replacements check the description, absent controls and, for InstaCAD, zero media requests.
- **Derived** — `instacad.spec.ts:90` assumed a bounded 3000 × 1640 sheet. The 017 camera uses window bounds and allows windows beyond home (`site/src/camera.ts:36-60`). T4 keeps the content fit check. It does not retest the whole sheet.
- **Derived** — The old Insider tests counted page timeouts by delay. Other demos can use the same delay. The new tests count Insider draws, exact hours and flags. The isolated fixture also checks pending timers.
- **Derived** — The old video tests used fixed waits. The replacements use media state, playback time, media query changes and popover events. The two-second pans are measurement intervals.

## Commands and results

**Observed** — `node --version` returned `v24.15.0`.
The in-memory page checks and project commands used `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'` and `$env:npm_config_offline = 'true'`.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-018-demos`, eight commits ahead of `origin/main`, head `4ea05a8`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat` | Exit 0. Read the instructions, spec, prior reports, code, tests and changes. |
| `New-Item`, `Copy-Item`, `Get-FileHash`, `Measure-Object -Property Length -Sum` | Exit 0. Copied the modules, styles, data and media. Four matching file pairs. Three media files, 730,276 bytes. |
| `node --input-type=module` with inline jsdom assertions on `buildPage()` | Before registration, exit 1 with `3 !== 5`. After registration, exit 0. Five demos, both T4 URL pairs, stills first and no active media attributes or sources. |
| `node --input-type=module` with both modules and simulated canvas, clock, resize, preference events, image decode and video | Exit 0 twice. Each run recorded 214 draws, two style reads, seven play calls, three load calls including cleanup, one poster decode and zero timers left. Layout getters threw on access. |
| `node --input-type=module` with jsdom, `gestures`, `windows` and simulated pointer capture | Exit 0. The 40 px Replay mouse move produced zero clicks, pans and window moves. Mouse click, touch cancel and a 40 px touch bar drag passed. |
| `node node_modules/prettier/bin/prettier.cjs --write site/demo-entries.ts site/src/gestures.ts site/src/demos/insider.ts site/src/demos/insider.css site/src/demos/insider-data.ts site/src/demos/instacad.ts site/src/demos/instacad.css tests/site-e2e/demo-steps.ts tests/site-e2e/insider.spec.ts tests/site-e2e/instacad.spec.ts tests/site-e2e/keyboard.spec.ts tests/site-e2e/page.spec.ts tests/site-e2e/requests.spec.ts` | Exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/insider.spec.ts` and `node node_modules/prettier/bin/prettier.cjs --write site/src/demos/instacad.ts tests/site-e2e/insider.spec.ts tests/site-e2e/instacad.spec.ts` | Exit 0 on both runs. |
| `node node_modules/typescript/bin/tsc --noEmit` | No diagnostics on three runs. Both full T4 runs exited 0. |
| `npm.cmd run lint` | First exit 1. Prettier flagged `tests/site-e2e/insider.spec.ts`. Final exit 0. ESLint passed and Prettier reported `All matched files use Prettier code style!` |
| `npm.cmd run site:e2e:all -- insider.spec.ts instacad.spec.ts --list` | Exit 0 twice. First 192 cases, then 198 in two files across six profiles before skips. Discovery only. |
| `git diff --check`, `git diff --exit-code -- src scripts` | Exit 0. No tracked whitespace errors or changes to live code or scripts. |

**Unverified** — The fixture cannot verify browser layout, codecs, requests or pointer capture.
The builder sandbox blocks esbuild (`tasks.md:5-8`). Claude runs Vitest, Vite and browser tests.
T5 measures pre-input bytes and performance. T7 covers the visual comparison.

Deviations: I updated the shared demo test helper and three existing checks for T4 controls and assets. No change to the templates or build configuration.

Worked around: None of the sandbox restrictions. I used only the fixture for page generation. No commit, push or deploy.

Hindsight: The first resize supplies the chart size without a layout getter. The poster can decode before the video has any sources.

## Handoff

- **Branch and head** — `spec-018-demos` at `4ea05a8`. Changes remain uncommitted.
- **Done** — T4 modules, styles, media, gesture rule, tests, builder checks and this report.
- **Not done** — Lead review, production build, browser execution, unit and live-site checks, size measurement and visual comparison. T4 stays unchecked.
- **Files touched** — `site/demo-entries.ts`, `site/src/gestures.ts`, `site/src/demos/{insider.ts,insider-data.ts,insider.css,instacad.ts,instacad.css}`, `site/public/media/{instacad-demo.mp4,instacad-demo.webm,instacad-poster.webp}`, `tests/site-e2e/demo-steps.ts`, `tests/site-e2e/{insider,instacad,keyboard,page,requests}.spec.ts`, `docs/specs/018-live-demos/build-T4.md`.
- **Next step** — Claude reviews the diff and new files. Run `npm run site:e2e -- insider.spec.ts instacad.spec.ts`, then the full site suite. Record the results before checking T4.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Diff read: Insider and InstaCAD ported; Replay added to the mouse rule in `site/src/gestures.ts`; media
in `site/public/media/`; the dropped and replaced old assertions (report § "Old assertions dropped or replaced") each
follow from a 017 or 018 rule.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 67 passed |
| Build and size | fixture `site:build` | Pass. Static JS and CSS 12,805 bytes gzip. Insider 2.02 + 0.54 kB, InstaCAD 1.09 + 0.58 kB gzip (JS + CSS); `dist-site/media/` has the three media files |
| Site e2e | `npm run site:e2e` | 583 passed, 0 failed (first run) |
