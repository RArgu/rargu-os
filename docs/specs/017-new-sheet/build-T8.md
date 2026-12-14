# 017 T8 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-13 |
| Base commit | `d33346d` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct jsdom checks passed.
The sandbox blocked esbuild in Vitest, Vite and both Playwright server starts.

**Unverified** — The production gzip total and T3 through T8 browser results need the lead's run.
T8 stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,56-59`.

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R14.a, R14.d, R14.g | `site/build-page.ts:188-190` adds a hidden ⤢ after Home. `site/src/expand.ts:34-38,71-100` enables it with popover support. The same section and button serve both states. The section keeps its heading reference and its parent. |
| R14, R15 | `site/src/expand.ts:39-69` starts a View Transition, or updates immediately without the API or under reduced motion. A preference change skips the transition. Restore invalidates any pending opening callback. |
| R14.e, R17 | `site/src/expand.ts:8-25,75-148` changes the region to a modal dialog. It makes the other windows, title block, panel and map box inert. The map box contains Zoom and the minimap (`site/page.html:35-47`). Focus moves to ⤡ and returns to ⤢. Tab wraps in both directions, including same-origin frame controls. |
| R14.e, R14.h | `site/src/expand.ts:102-148` creates a CloseWatcher for the session when available. The button, close request and Escape fallback share Restore. Restore destroys the watcher and removes key listeners. Same-origin frames need a listener in their document. |
| R14.a, R14.f | `site/src/site.css:433-474` fixes the popover to the visible edges and overrides the inline drag translation. The bar stays at the top. Safe-area padding keeps its button clear of the edges. |
| R14.b, R14.c | `site/src/site.css:50,416,476-534` gives the moving desktop group a solid background and a 5 px offset shadow. Notes keeps its yellow background. At 760 px or less, only the full view slides. Each motion takes 240 ms. |
| R14.e | `site/src/main.ts:126-137,154-156,178-193` stops gestures, map capture and glide. It guards camera moves during the dialog. `site/src/gestures.ts:5-7,69-70,188-209,227,292` guards sheet input. `site/src/windows.ts:90-114` suppresses reveal, bar reset and keyboard moves until focus returns. |
| R14.a–c | `tests/site-e2e/expand.spec.ts:67-146,151-312` pauses the real animations at readiness. It tests a 62% drag, desktop pixels, phone snapshot positions and animation keyframes in both directions. |
| R14.d–f, R15.a | `tests/site-e2e/expand.spec.ts:314-460` adds a live iframe before startup and checks its identity, load count and value. It also checks naming, focus, inert peers, sheet input, interrupted opening and rotation. |
| R14.g, R15.b | `tests/site-e2e/expand.spec.ts:462-517` removes APIs before startup for the fallback cases. It enables reduced motion midway through each direction and checks the next frame. |

**Derived** — R14.a exercises the moved window at 62%. R14.b uses a separate 100% view aligned to whole pixels for the 5 px comparison.
The full-view shadow falls outside the screenshot. The test compares the last visible 5 px there and the outer shadow on Restore.
At 50%, it compares the same motion with the grid visible and transparent. Pixels outside the box must change. No pixel inside may change.
See `tests/site-e2e/expand.spec.ts:151-266` and `docs/rebuild/research.md:207-218`.

## Commands and results

**Observed** — `node --version` returned `v24.15.0`. `npm.cmd --version` returned `11.12.1`.
The checks used `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'`.
The Playwright server also sets the fixture (`playwright.site.config.ts:12-20`).

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `d33346d`. The head stayed the same. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Get-Command`, `Select-String`, `Measure-Object`, `git diff`, `git diff --stat` | Read the rules, spec, task, handoffs, references, source, tests and changes. |
| `node --input-type=module -e` with a jsdom assertion on the fixture page | Before T8, exit 1 as expected. The page had 0 hidden Expand buttons. After the change, all 9 passed. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/src/expand.ts site/src/main.ts site/src/windows.ts site/src/gestures.ts site/src/site.css tests/site-e2e/expand.spec.ts` | Exit 0 on all four runs. The final run changed no files. |
| `npm.cmd run lint` | First two runs exited 1. ESLint passed, then Prettier flagged `tests/site-e2e/expand.spec.ts`. An inline Node check showed that a second format changed the wheel call. The final lint run exited 0. |
| `node node_modules/typescript/bin/tsc --noEmit` | Passed before the e2e file. Then exit 1 at `tests/site-e2e/expand.spec.ts(89,33)` and `(89,48)`, TS2362 and TS18048 for arithmetic on `endTime`. After conversion to a number, both later runs exited 0. |
| `npx.cmd vitest run tests/unit/site` | Exit 1. Vitest could not load the root Vite config. No tests ran. |
| `npm.cmd run site:build` | Exit 1 twice. The fixture page and type check passed. Vite could not load the site config. The email scan and production size check did not run. |
| `npm.cmd run site:e2e`, `npm.cmd run site:e2e:all` | Each exited 1. The fresh build failed at the same Vite step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `npm.cmd run site:e2e -- --list`, `npm.cmd run site:e2e:all -- --list` | Exit 0. Discovery listed 248 cases across four Chromium profiles and 372 across all six profiles, in eight files before skips. The all-profile list passed twice. |
| `node --input-type=module -e` with jsdom and Prettier diagnostics | Exit 0. jsdom had no native popover, inert, transition or CloseWatcher support. The formatting check converged on its second pass. |
| `node --input-type=module` with direct jsdom assertions | Exit 0 twice. The second run added a same-origin iframe. |
| `node --input-type=module` with `node:zlib` and `gzipSync` | Exit 0. Separate compression of ten source files totaled 18,293 bytes gzip. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. Git ignores the generated page. |

**Observed** — esbuild reported the directory error below. Vitest named the root config. The build and both Playwright servers named the site config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected retries of Vitest, the build and both browser suites with `Rejected("approval request failed")`.
It gave no further reason. I left the sandbox unchanged and made no repo copy.

**Observed** — The direct checks used the fixture HTML and source modules with simulated geometry, popovers, inert state, View Transitions and close requests.
They covered all nine windows, focus in both directions, keyboard and wheel guards, button Restore and Escape.
Five simulated watcher sessions covered interruption before and after the update, a motion change and cleanup.
The frame check preserved the document and input value. It checked Tab, Shift + Tab and Escape inside the frame.

**Observed** — Source gzip sizes in bytes were 2,333 for `main.ts`, 870 for `camera.ts`, 2,858 for `gestures.ts`, 2,134 for `windows.ts` and 1,046 for `live.ts`.
The rest were 1,758 for `expand.ts`, 872 for `panel.ts`, 1,547 for `minimap.ts`, 361 for `email.ts` and 4,514 for `site.css`.

**Unverified** — Go/no-go 2 needs the built JS and CSS total against 27,648 bytes (`site/checks.ts:38-100`).
The source total cannot establish a pass. Native focus, iframe loads, animation pixels, rotation, reduced motion and earlier browser tests need Playwright.
The mock comparison, owner preview and S22+ Back check belong to T11 (`docs/specs/017-new-sheet/tasks.md:71-85`).
Real Safari, Samsung Internet and 120 Hz remain unverified.

Deviations: None from T8. The visual test uses the visible edge when the outer shadow is offscreen.

Worked around: No sandbox restrictions. The jsdom checks used the source modules and the fixture.

Hindsight: Compare the same midpoint twice with different grid settings. This avoids mistaking a color in the still picture for a grid pixel.

## Handoff

- **Branch and head** — `spec-017-sheet` at `d33346d`. No commit or push.
- **Done** — T8 implementation, tests and this report. Lint, TypeScript, test discovery and direct checks passed.
- **Not done** — Lead review, Vitest, production build, gzip gate and browser verification of T3 through T8.
- **Files touched** — `site/build-page.ts`, `site/src/expand.ts`, `site/src/gestures.ts`, `site/src/main.ts`, `site/src/site.css`, `site/src/windows.ts`, `tests/site-e2e/expand.spec.ts`, `docs/specs/017-new-sheet/build-T8.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and both site e2e suites. Record the production gzip total and test results before checking T8.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T8 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 26 tests |
| Full unit suite | `npx vitest run` | The same three old failing files as in T1 to T7. No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 10,867 bytes gzip (limit 27 KiB) |
| e2e, first run | `npm run site:e2e` | 187 passed, 57 skipped, 4 failed: R15.b on 1280, 761 and 360, and R14.c on 390 |
| e2e, after the lead's test fixes | `npm run site:e2e` | 191 passed, 57 skipped |
| Firefox and WebKit | `npm run site:e2e:all` | **Not run.** Playwright 1.63 needs Firefox 1543 and WebKit 2359; the PC has 1555 and 2370. The download waits for the owner's OK. R14.g in Firefox and WebKit is **Unverified**, so the T8 box stays open |

**The four failures were test defects, not site defects.** The lead replayed each case in Chromium with a scratch
script (not in the repo):

1. R15.b: after `page.emulateMedia({ reducedMotion: "reduce" })`, the page got the media query's `change` event only
   after the test's first frame. One frame after that event the transition was skipped, and no animation was left.
   So the site ends the animation in the frame after it learns of the change. Fix: the test waits for the page's
   `change` event, then counts one frame (`tests/site-e2e/expand.spec.ts`, R15.b).
2. R14.c: the snapshot's left edge was 131 px off. The helper read the top-left corner from the group's transform
   matrix (`m.e`, `m.f`), but the transform applies around `transform-origin` (the box center). At the phone zoom
   0.577 that is (1 − 0.577) × 620 / 2 ≈ 131 px; at 100% (desktop) it is 0. A tap on ⤢ on the phone did not move the
   camera (checked before and after). Fix: the helper maps the corner through the origin.

Review of the code: ⤢ is added only when `showPopover` exists (`site/src/expand.ts:34`). Expand and Restore use
`popover="manual"` in a View Transition; the window stays in `#world` (`expand.ts:48-100`). The peers are made
`inert`, never an ancestor (`expand.ts:35-38,78`). A `CloseWatcher` exists only while a window is expanded, with a
keydown fallback for Esc (`expand.ts:102-143`). A Restore during the opening skips the transition and drops the
stale opening update (`expand.ts:48-56,59-61`). Tab and Shift + Tab wrap inside the window, also through a
same-origin live iframe (`expand.ts:8-25,127-136`). Desktop uses one name (`win`) with the background and shadow on
the group; the phone uses `win-small` and `win-big`, and only the big view slides (`site/src/site.css`).

**Owner judgment at T11:** the feel of Expand and Restore (240 ms) on the desktop and on the S22+, and Android Back
(R14.h).

### Firefox and WebKit run (Claude, 2026-12-14)

The owner approved the download. `npx playwright install firefox webkit` installed Firefox 155.0 (Playwright build
1543) and WebKit 26.6 (build 2359) from `cdn.playwright.dev`. **observed**

| Check | Command | Result |
|---|---|---|
| All browsers, first run | `npm run site:e2e:all` | 271 passed, 95 skipped, 6 failed (below) |
| After the lead's test fixes | `npm run site:e2e:all` | 275 passed, 97 skipped |
| R14.g in Firefox and WebKit | `npx playwright test -c playwright.site.config.ts --project=firefox --project=webkit -g "R14.g"` | 4 passed: no View Transitions gives an instant Expand and keyboard Restore; no popover hides every ⤢ |
| Lint | `npm run lint` | Pass |

The six failures and what the lead did:

1. **R14.b in Firefox and WebKit (2).** The screenshots of the moving box showed no window: plain white in Firefox,
   a faint see-through picture in WebKit, and a white last frame. A minimal page (one black box that grows in a
   4 s view transition) gives the same result: at 50%, Chromium draws a box between the two sizes; Firefox shows
   the end size at once; WebKit draws nothing. So these headless Windows builds do not draw view transitions in
   screenshots, and the pixel test cannot judge them here. **derived** R14.b now skips outside Chromium with that
   reason. **Unverified:** the look of Expand and Restore in real Firefox and Safari. Real Safari is on macOS and iOS
   only; the owner can check Firefox at T11.
2. **No-JS tests in Firefox (2, from T3).** With JavaScript off, Firefox never settles a promise that the test
   awaits in the page (`document.fonts.ready`, `img.decode()`), so both tests timed out. They now poll
   `document.fonts.status` and `img.complete`. These tests had not run in Firefox before.
3. **Tab order in WebKit (2, from T5).** WebKit, like Safari by default, skips links on Tab (Option + Tab reaches
   them). The test now leaves links out of the expected Tab order in WebKit. The site does not change Tab behavior.

No site code changed. T8 is done.
