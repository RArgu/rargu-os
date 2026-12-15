# 018 T2 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `459a1d9` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, frame comparison, Node fixture checks and Playwright discovery passed. See the commands below.

**Unverified** — Claude runs the production build, Vitest and browser tests under `docs/specs/018-live-demos/tasks.md:3-10,28-34`.
T2 stays unchecked. I found no need for a visible change beyond the approved 018 loading and fallback rules.
The screenshot comparison belongs to T7 (`tasks.md:55-60`).

## Changes

**Observed** with `Get-Content`, `Select-String`, `Get-FileHash` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R1, R3 | `site/demo-entries.ts:1-6` lists Castle Wars. `site/build-page.ts:267-270,281` puts the development URLs on its template. The still stays first. |
| R3, R8 | `site/vite.config.ts:14-25` gives Rollup separate HTML, TS and CSS inputs. It preserves the named exports that T1 imports by URL. No plugin was added. |
| R3, R8 | `site/checks.ts:11-31,69-73,122-128` replaces both source paths with the hashed files from the Vite manifest. It checks both files, removes the manifest and rejects unresolved source URLs. |
| R2 | `site/generate-castlewars.ts:7-76` reads the six exports in canvas order. It checks frame coordinates, sizes, durations, tag names and inclusive ranges. Errors identify the file. |
| R2 | `site/generate-castlewars.ts:78-110` checks the PNG signature, IHDR dimensions, chunk bounds, checksums, data and end marker. The browser decodes the pixels. |
| R2 | `site/generate-castlewars.ts:112-136` formats the module with the existing Prettier package. `node site/generate-castlewars.ts` writes `site/src/demos/castlewars-frames.ts:1-111`. The first step of `site:build` compares it in memory and accepts either checkout line ending (`package.json:17`). |
| R1, R2 | `site/art/castlewars/*.json` and `site/public/castlewars/*.png` match the twelve files in `src/apps/castlewars/art/`. Only the PNGs go in the public folder. |
| R1, R4, R7 | `site/src/demos/castlewars.ts:1-110` uses the same six draw positions and one timeout. Each unit retains its remaining frame time. The tick reads canvas bitmap dimensions and frame data. It reads no layout. |
| R1, R3, R7 | `site/src/demos/castlewars.ts:112-204` waits for all six decodes. A failure resolves to the unit error and Retry. Retry loads only missing images. `show` controls the timer. `unmount` aborts listeners and discards late results. `site/src/demos/motion.ts:1-2` supplies the motion preference. |
| R1, R3 | `site/src/demos/castlewars.css:1-83` keeps the real controls usable during decode. It crops the duplicate toolbar and names from the still while loading. The canvas can shrink under the taller touch bar. The footer uses `site/src/site.css:458-467`. |
| R5 | `site/src/gestures.ts:123-132` cancels a mouse drag from a demo button without panning. Touch keeps the sheet's pan rule. Castle Wars has no pointer handler or `ownPresses`. |

**Derived** — For T3 and T4, add each ID to `site/demo-entries.ts:2`. Supply `site/src/demos/<id>.ts` and `<id>.css` as separate entries.
The TS module exports `mount`, `show` and `unmount`. T1 loads the stylesheet separately and retries both URLs (`site/src/demos/index.ts:53-106`).

## Size and requests

**Observed** — `site/checks.ts:44-119` counts the static import graph, stylesheets and preloads once per file.
Template URLs do not start requests. T1 starts the import and stylesheet after load when near or activated (`site/src/demos/index.ts:69-84,109-156`).

**Derived** — The static total is a lower bound. The 27 KiB gate includes near demos fetched before input.
`tests/site-e2e/requests.spec.ts:12-51,67-76,113,169` waits for Castle Wars and network idle before input.
It counts the actual JS and CSS response bodies with gzip. It allows the six named PNGs and retains the existing post-input image restriction.
T5 covers the full set of near and far demos (`tasks.md:46-50`). **Unverified** — Production bytes and the gate result.

## Tests

**Observed** in the test sources. **Unverified** under Vitest and in browsers.

- `tests/unit/site/castlewars-frames.test.ts:21-99,103-146` uses temporary copies. It covers R2.a, malformed rectangles, durations, tag ranges, truncated files and corrupt PNG chunks.
- `tests/unit/site/checks.test.ts:91-120` checks manifest replacement, removal, static size and a missing entry.
- `tests/site-e2e/page.spec.ts:16-42` checks the output folders and exact PNG list.
- `tests/site-e2e/keyboard.spec.ts:25-31,96-107` waits for the real demo, excludes hidden Retry and measures the original focus outline against the window fill.

The following line references map `tests/e2e/castlewars.spec.ts` to `tests/site-e2e/castlewars.spec.ts`.
The new tests read the JSON independently and record real canvas calls on a controlled clock (lines 20-124).

| Old lines | New lines | Coverage |
| --- | --- | --- |
| 245, 267, 299 | 126-219 | Names, Pause, footer, pressed states, all five loops, per-unit durations, pixel rendering at 160% and theme colors. |
| 319, 352, 371 | 221-266 | Far to near, one JS and CSS request, six PNGs, first draw while unseen, project and focus before camera paint. |
| 392 | 268-334 | Repeated activation, one handler, canvas identity, Pause, Expand and Restore. Another expanded window stops the running demo. |
| 428, 444 | 336-394 | No-JS still, delayed stylesheet, a held image and all eight demo requests after load. |
| 528, 551 | 396-470 | Choose walk before decode, fixed footer, HTTP 500, Retry focus, seven total PNG requests and four idle advances in 1.6 seconds. |
| 595, 624, 641, 655 | 472-526 | Pan and simulated hidden tab, both running and paused. Resume preserves the time left on the current frame. |
| 680, 715 | 528-556 | Alt + Left, bar double-click to send the window home out of view, then Reset and resume. |
| 790, 845 | 571-650 | Tab, Enter, Space, focus, canceled mouse movement, direct touch tap and a press that stops a glide. |
| `tests/e2e/wip-motion.spec.ts:138,159,170,183` | 652-698 | First frames for all six units, motion changes in both directions and Pause. |
| New R4.b | 558-569 | The real demo draws over two seconds without script layout reads. T5 adds the pan measurement. |

### Old assertions dropped or replaced

- **Derived** — Line 428's JavaScript warning conflicts with the 018 R3 still fallback (`spec.md:81`). The new test checks the picture and absent controls.
- **Derived** — Lines 352, 371 and 444 used the old scroller, fixed camera coordinates and a sprite that delayed page load.
  The new camera paints transforms. Demos start after load. `tests/site-e2e/camera.spec.ts:94-127` checks the 017 start view. Pentimento belongs to T3.
- **Derived** — Lines 680 and 715 used window inertia and a delayed keyboard reveal.
  The new sheet releases the window at the pointer and reveals keyboard moves immediately (`site/src/windows.ts:141-157,226-232`).
  The replacement checks a real window move with a stationary camera.
- **Derived** — Page-wide timeout counts also include other demos. The new cases check Castle Wars draw counts, timestamps and pause intervals instead.

## Commands and results

**Observed** — Node reported `v24.15.0` with `node --version`.
All page checks used `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'`.
I set `$env:npm_config_offline = 'true'` for npm checks.

| Command | Result |
| --- | --- |
| `git status --short --branch --untracked-files=all`, `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-018-demos`, four commits ahead of `origin/main`, head `459a1d9`. Git warned about permission to read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --stat` | Read the task, source, installed Vite code, tests and diff. |
| `New-Item`, `Copy-Item`, `Get-FileHash`, `Measure-Object -Property Length -Sum` | Twelve matching SHA-256 hashes, 95,012 bytes total. Copied the old TS and CSS before editing. |
| `node --input-type=module` with a jsdom assertion on `buildPage()` | Before registration, exit 1 with `0 !== 1` matching templates. After registration, exit 0 with exactly one registered demo. |
| `node site/generate-castlewars.ts --check` | Before generation, exit 1 with `ENOENT` naming `site/src/demos/castlewars-frames.ts`. All checks after generation exited 0. |
| `node site/generate-castlewars.ts` | Exit 0. Wrote the checked-in source module. |
| `node --input-type=module` with temporary copies and a sample manifest | Exit 0 twice. First 15, then 17 invalid fixtures rejected by name. Valid frames matched. Both URLs changed and the manifest was removed. The fixture's only static JS file measured 30 bytes gzip. |
| `node --input-type=module` with jsdom, mocked images, canvas and timers | Exit 0 twice. Early selection, failed decode, Retry, focus, visibility, Pause, reduced motion, unmount and remount passed. The final run also checked the reset footer. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/checks.ts site/demo-entries.ts site/generate-castlewars.ts site/vite.config.ts site/src/demos/castlewars.ts site/src/demos/castlewars.css site/src/demos/motion.ts tests/unit/site/castlewars-frames.test.ts tests/unit/site/checks.test.ts tests/site-e2e/castlewars.spec.ts tests/site-e2e/keyboard.spec.ts tests/site-e2e/requests.spec.ts tests/site-e2e/page.spec.ts` | Exit 0. Two later runs on edited subsets also exited 0. The generator formats its own output. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 on all four runs. No diagnostics. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `npm.cmd run site:e2e:all -- castlewars.spec.ts --list` | Exit 0 twice. First 120, then 132 tests in one file across six profiles, before skips. Discovery only. |
| `git diff --check`, `git diff --exit-code -- src scripts/castlewars-frames.ts` | Exit 0. No tracked whitespace errors or live-source changes. |

**Unverified** — I left `npm test`, `npm run site:build`, `npm run site:e2e` and the live-site regression checks to the lead.
The assigned workspace sandbox blocks esbuild (`tasks.md:5-8`). The sample manifest does not prove Vite output or browser timing.

Deviations: I adjusted the existing gesture handler and the 017 keyboard, file and request checks for the first real demo. The generator lives in `site/`.

Worked around: None of the sandbox restrictions. No dependency, plugin, external request, storage, commit, push or deploy.

Hindsight: The still already contains buttons and captions. Masking those parts during decode lets visitors choose an animation without duplicate controls.

## Handoff

- **Branch and head** — `spec-018-demos` at `459a1d9`. Changes remain uncommitted.
- **Done** — T2 code, art, generated module, tests, builder checks and this report.
- **Not done** — Lead review, production manifest, gzip gate, Vitest, browser checks and visual comparison.
- **Files touched** — `package.json`, `site/{build-page,checks,demo-entries,generate-castlewars,vite.config}.ts`, `site/art/castlewars/*.json`, `site/public/castlewars/*.png`, `site/src/gestures.ts`, `site/src/demos/{castlewars.ts,castlewars.css,castlewars-frames.ts,motion.ts}`, `tests/unit/site/{castlewars-frames,checks}.test.ts`, `tests/site-e2e/{castlewars,keyboard,page,requests}.spec.ts`, `docs/specs/018-live-demos/build-T2.md`.
- **Next step** — Claude reviews the diff, including new files. Run `npm test`, fixture `npm run site:build` and `npm run site:e2e`. Record results before checking T2.
- **Method** — agent-skills: n/a (builder)

## Round 2

Codex, 2026-12-14. Same builder assignment, machine and base commit as Round 1. Only the tests and this report changed.

**Observed by Claude before Round 2** — `npm run lint` passed. `npx vitest run tests/unit/site` passed 67 tests.
The fixture `npm run site:build` passed with 12,706 bytes gzip for static JS and CSS.
The separate Castle Wars files measured 1.52 kB gzip for JS and 0.60 kB gzip for CSS.
`npm run site:e2e` had 355 passes and 10 failures (local `docs/handoffs/2026-12-14-astra-018-T2b-prompt.md:5-7`).

### Causes and changes

1. **R6.f, hidden Retry.** **Observed** — The selector included every button, even hidden Retry (local `docs/handoffs/2026-12-14-018-T2-failures.txt:9-19`).
   Castle Wars hides Retry until a decode fails (`site/src/demos/castlewars.ts:112-136`, `site/src/demos/castlewars.css:71-74`).
   **Derived** — A hidden button cannot take focus. The markup already matches the live site (`scripts/sheet-content.ts:310`, `site/build-page.ts:189`).
   `tests/site-e2e/camera.spec.ts:343-373` waits for the demo and selects visible links and buttons, including those offscreen.
   After each focus it still checks the active element and both scroll axes on the viewport and document (`docs/specs/017-new-sheet/spec.md:146-147`).
   The failed-image case still focuses visible Retry and presses Enter (`tests/site-e2e/castlewars.spec.ts:443-471`).

2. **R3 and R9, project and focus from far.** **Observed** — The failure was at the original line 255, before either action or `loaded(page)`.
   All six PNG requests were already in the log (local `docs/handoffs/2026-12-14-018-T2-failures.txt:24-47,82-105`).
   **Derived** — The setup panned after `load` and font readiness. The loader could already have seen the initial near window (`site/src/demos/index.ts:122-156`).
   `tests/site-e2e/castlewars.spec.ts:82-97,119-129` now sends the wheel event on `DOMContentLoaded`, after module setup and before `load`.
   The pan updates the camera immediately (`site/src/gestures.ts:212-225`, `site/src/main.ts:157-163`).
   `tests/site-e2e/castlewars.spec.ts:226-245,269-284` checks the far position and zero early requests.
   After activation, it checks one JS file, one stylesheet, six PNGs, readiness, focus and viewport entry.
   R3 and R9 require loading and focus retention. They impose no order between readiness and camera paint (`spec.md:81,87,106-110`).
   I removed the old check that the camera stayed still through all six decodes. The production load order is unchanged.

3. **R3.a, near but unseen.** **Inferred** — The same late pan raced the first Near check.
   The lead saw failures at 1280, 761 and 360. The saved rerun passed this case and contains no original assertion for it.
   See the local `docs/handoffs/2026-12-14-astra-018-T2b-prompt.md:20-22` and `docs/handoffs/2026-12-14-018-T2-failures.txt:2-9,138-140`.
   `tests/site-e2e/castlewars.spec.ts:226-267` uses the same early pan and checks again 2 px outside Near.
   After crossing, it waits for the ready state and all eight request events. It checks the same list again after the first animation advance.
   The one-second virtual interval tests that no second draw occurs while unseen. The test waits for viewport entry and a new draw after activation.

### Round 2 checks

**Observed** — Node `v24.15.0`. I used the same email fixture and offline npm setting as Round 1.

| Command | Result |
| --- | --- |
| `Get-Content`, `Select-String`, `git diff`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Read the failures, specs, code and pending T2 changes. PowerShell rejected one brace expression and could not find `rg`. The native file searches succeeded. Git warned about the global ignore file. |
| `node --input-type=module` with jsdom and the fixture page | The first probe missed a removed link. A second probe used load states. The final probe observed link insertion and compared URL paths after an absolute URL mismatch. It passed all 16 scenarios at widths 1280, 761, 390 and 360. Each late pan reproduced an early start. Each early pan allowed exactly one start on crossing, focus or project press. Of 30 candidates, 29 remained without hidden Retry, including six demo controls. This checks setup and activation only. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `npm.cmd run lint` | First exit 1 on Castle Wars formatting. Final exit 0. ESLint and Prettier passed. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/castlewars.spec.ts` | Exit 0. |
| `npm.cmd run site:e2e:all -- camera.spec.ts castlewars.spec.ts --list -g "R6.f focus\|R3.a loads both\|R3, R9 .* from far"` | Exit 0 twice. Discovered 24 cases in two files across six profiles. |
| `git diff --check`, `git diff --exit-code -- src scripts/castlewars-frames.ts` | Exit 0. No tracked whitespace errors or live-source changes. |

**Unverified** — Browser timing and scroll behavior after these edits. The builder sandbox blocks esbuild (`tasks.md:5-8`).

Deviations: I replaced the pre-paint assertion with the R3 and R9 checks above. No site code changed in Round 2.

Worked around: None of the sandbox restrictions. No commit, push or deploy.

Hindsight: Set the far position before the page load event. Check that position and the request log before each first activation.

## Handoff

- **Branch and head** — `spec-018-demos` at `459a1d9`. T2 remains uncommitted.
- **Done** — Round 2 test fixes, lint, TypeScript, fixture checks and Playwright discovery.
- **Not done** — Browser execution after the changes, full unit and live-site checks, and the T7 visual comparison. T2 stays unchecked.
- **Files touched** — `tests/site-e2e/camera.spec.ts`, `tests/site-e2e/castlewars.spec.ts`, `docs/specs/018-live-demos/build-T2.md`.
- **Next step** — Claude repeats the affected Chromium cases, then runs the full `npm run site:e2e` with its fresh fixture build. Record the results before checking T2.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed.** Diff read: `site/demo-entries.ts` (demo entries), `site/vite.config.ts` (extra Rollup inputs and a
manifest), `site/checks.ts` (`linkDemos` writes the hashed URLs into the templates and deletes the manifest),
`site/generate-castlewars.ts` (`--check` in `site:build`), `site/src/gestures.ts` (a mouse press on a demo button
keeps capture, R5), the demo and its tests. `src/` and `scripts/castlewars-frames.ts` unchanged (`git diff --stat`).
Round 2 changed only tests; I checked each reason against the spec (R6.f still checks both scroll axes; R3 does not
order the load against the camera's paint).

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 67 passed |
| Build and size | fixture `site:build` | Pass. Static JS and CSS 12,706 bytes gzip; Castle Wars chunk 1.52 kB JS, 0.60 kB CSS gzip |
| Site e2e | `npm run site:e2e`, twice | 366 passed, 0 failed, both runs |

Not yet: the visual comparison with today's Castle Wars window (T7), and the pre-input total with near demos in the
browser (T5).
