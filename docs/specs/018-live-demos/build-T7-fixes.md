# 018 T7 fixes

| Provenance | Value |
| --- | --- |
| Agent | Astra, Codex builder |
| Model | GPT-6 |
| Date | 2026-12-14 |
| Branch and base | `spec-018-demos` at `b1a8b86` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** with `git diff`, `npm.cmd run lint` and the commands below — I changed eight accepted findings and addressed 17 browser failures. Lint, TypeScript, the frame comparison and the Node checks passed.

**Unverified** — The lead runs the production build, Vitest and Playwright under `docs/specs/018-live-demos/tasks.md:3-10`. T7 stays open. The first two sections describe the Round 1 files. Round 2 updates Restore and the WebM check.

## Accepted findings

**Observed** with `Get-Content`, `git grep -n` and `git diff` — The dispositions are in `docs/review/spec-018-impl-review-codex.md:37-54`. I left findings 3, 5, 6, 9 and 12 unchanged. The lead owns 14.

**Derived** — The causes below follow from the reviewed code. The line numbers refer to the changed files. Browser test paths start at `tests/site-e2e/`.

| Finding | Cause and change | Coverage |
| --- | --- | --- |
| 1 · R3.c | Retry changed the entry and CSS URLs. The failed shared import kept its URL. I deleted `site/src/demos/motion.ts`. Each entry now owns its query in `site/src/demos/castlewars.ts:4-5`, `crawler.ts:4-5`, `pentimento.ts:3-4`, `insider.ts:11` and `instacad.ts:3`. `site/checks.ts:26-30,50-64` rejects a static dependency and names both files. | `tests/unit/site/checks.test.ts:91-128` builds a fixture with an import and one without. `requests.spec.ts:15-24` drops the shared chunk from the allowed requests. `castlewars.spec.ts:444-508` checks both fresh URLs on a real demo. |
| 2 · R6, R9 | A hidden Run button still had a layout box. The dialog canceled Tab and tried to focus it. `site/src/expand.ts:9-24` uses `checkVisibility({ visibilityProperty: true })`. | `demos-frame.spec.ts:195-217` holds the first draw. Tab cycles between Restore and the link, then reaches Run after the draw. |
| 4 · R1, R9 | The transcript and summary lived in inert templates. `site/build-page.ts:184-194,219,243,277-281,296` writes each description once outside the template. Each still and its live element reference the same text. `site/src/site.css:420-429` supplies the screen reader style before demo CSS loads. | `instacad.spec.ts:95-105,487-503` and `insider.spec.ts:243-253,598-613` check the accessible descriptions with and without JavaScript. |
| 7 · R2 | A correct chunk checksum can hide an invalid compressed stream. `site/generate-castlewars.ts:93-120` joins the IDAT chunks and inflates them with a size limit. It expects one filter byte and one byte per pixel per row for these six exports. | `tests/unit/site/castlewars-frames.test.ts:125-152` rebuilds valid checksums over corrupt data and over a valid stream with too few bytes. |
| 8 · R4.b | The log set `scrollTop` after each text change. The browser could need layout to clamp it. `site/src/demos/pentimento.ts:83-90` now writes only the text and sketch state. `site/src/demos/pentimento.css:67-87` uses a reverse column with spare space below short logs. | `layout-reads.ts:16-31,43-58` records and tests both scroll setters. `pentimento.spec.ts:32-97,208-216` checks the five-line fit, the last character after each wrapped command and reads during a pan. |
| 10 · R3 | Castle Wars treated a failed decode as ready. `site/src/demos/castlewars.ts:148-162` rejects mount on the first failure. `site/build-page.ts:201` and `site/src/demos/castlewars.css:61-72` keep the loading message. Only the frame offers Retry and returns focus to the window (`site/src/demos/index.ts:79-105`). | `castlewars.spec.ts:416-440,444-508` holds a sprite and separately fails one. It checks the still, error, single Retry, focus, fresh JS and CSS, second knight request, all six new decodes and draw times. |
| 11 · R9 | A window outside the free view could trigger a camera move before the control check. `demos-frame.spec.ts:474-532` zooms to 25% and tests the next 24 sheet pixels against the view and map. | The same test checks that the whole window fits and its center misses the map. Only Run would cross it. Alt+Down must move the window and keep Run clear. See `site/src/windows.ts:93-136`. |
| 13 · R3, R4 | No demo used the mount context. No caller looked up a demo by ID. `site/src/demos/index.ts:5-9,37,79,122-146` calls `mount(area)` and iterates an array. `site/README.md:37,57-61` documents the contract. | `demos-frame.spec.ts:105,168,272,378` covers first load, first draw, visibility changes and two active demos. |

## Browser failures

**Observed** with `Get-Content` — The numbers and log lines refer to `docs/handoffs/2026-12-14-018-T7-fw-failures.txt:1-261`. The log contains 13 Firefox failures and four WebKit failures.

**Inferred** — Firefox discarded the queued close `toggle` when Restore removed `popover` immediately after `hidePopover()`. The role changed to region, but both the test listener and the demo frame missed the event. The failure also occurred without the shared helper (log lines 14-33 and 66-98).

**Observed** in `site/src/expand.ts:49-63,87-90,116-129` — Restore now waits for the native close event before removing the attribute. The View Transition waits for that update. An interrupted opening that never showed a popover has no close event to await. The frame checks `:popover-open` during the event (`site/src/demos/index.ts:158-168`). The helper still waits for `toggle` (`demo-steps.ts:117-128`).

| Log case and lines | Cause and fix | Covering test |
| --- | --- | --- |
| 1 · Firefox 1-13 | **Site.** The desktop still sized the demo independently of the remaining height. The footer missed the edge by 2 px. `site/src/site.css:497-501,542-551` gives the remaining space to the Crawler demo. The 1 px limit stays. | `crawler.spec.ts:82-133` at 1440 × 900 |
| 2 · Firefox 14-33 | **Site.** The missing close event left Crawler at `010`. The Restore change above lets it resume. | `demos-frame.spec.ts:378-432`, normal Restore, history ends in `101` and ticks resume |
| 3 · Firefox 34-53 | **Test.** Firefox showed the HTML attribute and returned `undefined` for the property. Check `playsinline` in all engines and verify `playsInline` wherever exposed. | `instacad.spec.ts:144-205`, especially 197-200 |
| 4 · Firefox 54-65 | **Site.** Tab reached the video without controls before Run. `site/build-page.ts:219` gives the video `tabindex="-1"` and retains its description. | `keyboard.spec.ts:19-75`, light |
| 5 · Firefox 66-78 | **Site.** Castle Wars stayed at 36 draws after Restore. The close event now refreshes visibility even when CastleSiege was expanded. | `castlewars.spec.ts:328-353` checks both windows |
| 6 · Firefox 79-98 | **Site.** Restore during opening also left Crawler at `010`. The same close path runs after the transition stops. | `demos-frame.spec.ts:378-432`, interrupted opening |
| 7 · Firefox 99-110 | **Site.** The same extra video stop occurred in dark mode. `site/build-page.ts:219` removes it from sequential focus. | `keyboard.spec.ts:19-75`, dark |
| 8 · Firefox 111-131 | **Site, inferred.** The extra stop explains why Run lacked focus after the held script arrived. The same video change preserves the link-to-Run order. | `demos-touch.spec.ts:208-286` checks Tab, camera reveal, Enter and focus |
| 9 · Firefox 132-145 | **Site.** The helper waited for the close event on Insider. Restore now preserves it. | `insider.spec.ts:405-431` checks the canvas, hour and flags |
| 10 · Firefox 146-159 | **Site.** Crawler also lost the close event. Restore now preserves it. | `crawler.spec.ts:289-319` checks the lists, Pause and stream |
| 11 · WebKit 160-172 | **Site.** The same 2 px footer error as case 1. The flex layout in `site/src/site.css:497-501,542-551` keeps the footer at the edge. | `crawler.spec.ts:82-133`, unchanged 1 px limit |
| 12 · Firefox 173-186 | **Site.** The video test waited for the missing close event. Restore now preserves it. | `instacad.spec.ts:417-444` checks node identity, playback and footer fit |
| 13 · Firefox 187-200 | **Site.** Pentimento also lost the close event. Restore now preserves it. | `pentimento.spec.ts:218-245` checks the canvas, log and sketch |
| 14 · WebKit 201-213 | **Test.** Playback advanced and selected MP4. Playwright reported only the poster. `instacad.spec.ts:179-205` checks playback, URLs and attributes before the conditional skip below. | `instacad.spec.ts:144-205`, far, near and Run |
| 15 · Firefox 214-227 | **Site.** The helper waited on the chart's Restore. The native close event now lets the video resume. | `instacad.spec.ts:447-470` checks the pause and restart time |
| 16 · WebKit 228-247 | **Test, inferred.** Media bypassed `page.route`, so neither source failed. `instacad.spec.ts:385-405` supplies two missing local paths, then restores the originals for Try again. | `instacad.spec.ts:370-413`, both sources fail, error message, status and recovery |
| 17 · WebKit 248-260 | **Test, inferred.** The routed MP4 still played. `instacad.spec.ts:377-409` supplies a missing MP4 and leaves the real WebM URL intact. | `instacad.spec.ts:370-413`, MP4 fails, playback advances and `currentSrc` ends in WebM |

**Inferred** — The Crawler difference could come from text metrics or rounding. The log gives only the absolute gap. The CSS accommodates either direction.

**Unverified** — Two conditional skips apply only to WebKit. Case 14 skips if playback succeeds but Playwright reports no media request (`instacad.spec.ts:201-205`). A reported request must still match the selected source. Case 17 skips only if WebKit reports no VP9 WebM support through `canPlayType` (`instacad.spec.ts:377-384`). Case 16 runs in every engine. No new Firefox skip.

## Commands and results

**Observed** — I used `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` for page generation and project checks. I set `$env:npm_config_offline='true'` for npm.

| Command | Result |
| --- | --- |
| `git status --short --branch -- . ':!content'`, `git rev-parse --short HEAD`, `node --version` | Branch and base as above. The review files were already untracked. Git warned about access to the global ignore file. |
| `node --input-type=module` with temporary build fixtures and jsdom | Before the fixes the checks missed static imports, re-exports and three bad PNG streams. The stills lacked their references. After the fixes all checks passed, including the valid files, unique descriptions and video Tab setting. |
| `node --input-type=module` with the frame, Castle Wars, Pentimento and jsdom | Passed with simulated decodes, canvas, visibility, timers, popovers and transitions. One failed load, one Retry, 12 decode attempts, six initial draws. Tab skipped hidden Run. Two closes resumed the other demo. Both scroll setters registered. Four sketch ticks logged zero layout reads. |
| `node --input-type=module` with InstaCAD and `windows.ts` | Simulated source errors and Try again passed. At 25% with simulated rectangles, Alt+Down caused one camera move for Run and zero for the window center. |
| `node node_modules/prettier/bin/prettier.cjs --write` on the edited TS and CSS files | Passed. |
| `node node_modules/typescript/bin/tsc --noEmit` | Initial runs reported TS7006 and TS2684 in the setter wrapper. I typed the offset and property descriptor. Both final runs passed. |
| `node site/generate-castlewars.ts --check`, `npm.cmd run lint` | Both passed twice. ESLint and Prettier passed. |
| `git diff --check -- site tests`, `git diff --exit-code -- src scripts` | Passed. No live code or script changes. |

**Unverified** — I did not run esbuild, Vite, Vitest or Playwright. The simulations cannot establish native event timing, CSS fit, codec support, visual parity or production size.

Deviations: None from the assigned fixes. I left the lead's review files and T7 checkbox unchanged.

Worked around: The media failure tests use missing same-origin paths because WebKit can bypass Playwright routes. The two conditional skips are above.

Hindsight: A changed role did not prove that the browser delivered the close event. The second demo's draw count exposed the effect on visitors.

## Round 2

Astra, 2026-12-14. Same branch and base. I worked on the uncommitted Round 1 files.

**Observed by the lead** — Lint and 70 site unit tests passed. The first `npm run site:e2e:all` had 932 passes.
The second had 931 passes and four failures (`docs/handoffs/2026-12-14-018-T7r2-failures.txt:77-84`).
The repeat counts below come from the lead's Round 2 request. Test paths start at `tests/site-e2e/`.

### 1. Firefox, reduced motion (3 failures in 3 repeats)

**Observed** — The next frame still showed Restore and its icon (log lines 21-42).
Round 1 waited for the close event before changing the label and role. The icon depended on the `popover` attribute.

**Change** — `site/src/expand.ts:49-69,79-110,122-132` restores the bar, focus, peers and sheet state in the same update.
Only removal of `popover` waits for the native `toggle`. A rapid reopen cancels that removal.
The demo listener still receives the close event (`site/src/demos/index.ts:158-168`).
`site/src/site.css:221-233,507-555,589-596`, `site/src/demos/instacad.css:72-82` and `site/src/demos/pentimento.css:25-33` use `aria-modal` for the expanded layout.
The sheet overrides [Firefox's default closed popover styles](https://github.com/mozilla-firefox/firefox/blob/main/layout/style/res/html.css#L982-L1002) during that interval.
`site/src/main.ts:159-174` clears stale control boxes on resize. It and `site/src/windows.ts:68-89` use the same modal state for measurements.

**Coverage** — `icons.spec.ts:36-64` checks the next frame. `demo-steps.ts:117-128` still waits for the native event.
`demos-frame.spec.ts:378-432,474-532` checks both Restore paths and keyboard movement near the map. `castlewars.spec.ts:328-353` checks resumed draws.

### 2. Chromium at 761 px, Castle Wars (4 failures in 5 repeats)

**Observed** — The status existed without `hidden` (log lines 1-20). The modeled window starts at x = 816.26 px, outside the view but near.
The lazy still has 596 × 314 attributes (`site/src/layout.ts:26-31`, `site/build-page.ts:296`). Its loading rule set both dimensions to `auto`.

**Inferred** — Before the JPEG arrived, the stage could shrink to zero height. The status fills that stage (`site/src/demos/castlewars.css:52-68`).
The former child span could extend beyond the box. Round 1 put the text directly in the box (`site/build-page.ts:201`).

**Change and coverage** — `site/src/demos/castlewars.css:11-20` sets the still width to the window width less both borders.
The declared ratio reserves the height. `castlewars.spec.ts:368-415` now holds the JPEG and knight PNG together.
It still checks the visible status, camera and eight request times. Lines 418-442 check the controls and footer through decode.

### 3. WebKit, WebM fallback (3 failures in 3 repeats)

**Observed** — The status stayed empty for 15 seconds (log lines 55-76).
`ffprobe -v error -count_frames -show_streams site/public/media/instacad-demo.webm` identified 420 VP9 Profile 0 frames, 1280 × 720, codec `vp09.00.31.08`.
PowerShell `Windows.Media.Core.CodecQuery.FindAllAsync` returned one H.264 decoder and zero VP9 decoders in this sandbox.
`Windows.Media.Playback.MediaPlayer` advanced the MP4 to 488 ms. The WebM had zero width and zero progress after five seconds.

**Inferred** — This Windows WebKit installation lacks a usable VP9 decoder. The installed revision is 2359 (`node_modules/playwright-core/browsers.json:26-34`).
I found Media Foundation functions in its `WebCore.dll` with Node `readFileSync`.
[WebKit's Windows backend](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/graphics/win/MediaPlayerPrivateMediaFoundation.cpp#L166-L203) checks the container MIME type. A positive `canPlayType` result alone cannot confirm VP9 playback.

**Change and coverage** — `instacad.spec.ts:368-415,417-456` checks the file response and exact codec only for WebKit's fallback case.
A separate muted video must report width and advance time. Unsupported media, a decode error or five seconds without progress gives a specific skip reason.
HTTP, network and permission failures still fail. After successful playback the original test must still select WebM and play after an MP4 failure.
The two-source error and Try again case runs unchanged.

### 4. WebKit, resize before Restore (3 passes in 3 repeats)

**Derived** — The camera assertion failed before Escape (log lines 43-54). Restore had not started.
The test clock runs animation frames on timers (`node_modules/playwright-core/types/types.d.ts:20467-20478`, `node_modules/playwright-core/lib/coreBundle.js:12023`).
Those frames do not guarantee native resize delivery. **Inferred** — The failed run read the old camera before resize reached the sheet.

**Change and coverage** — `expand.spec.ts:488-517` waits for the expanded width of 390 px instead of counting two simulated frames.
That width comes from the sheet's resize measurement (`site/src/main.ts:28-35,176-197`, `site/src/site.css:512-518`).
The camera change before Escape, focus and full button visibility remain required. No change to the camera algorithm.

### Round 2 checks

**Observed** — I used the same email fixture and offline npm setting as Round 1.

| Command | Result |
| --- | --- |
| `node --input-type=module` with jsdom, `buildPage()`, `expand` and `demos` | The delayed event first reproduced the stale label. The edited code passed label, icon selection, focus, peer, rapid reopen, interrupted transition and four close notification checks. The Castle Wars fixture checked the width rule and status visibility without a decoded JPEG. |
| `node --input-type=module` with `windows` and simulated rectangles | With cleanup pending, a covered button first caused zero camera moves. After the modal check changed, Alt+Right caused one move at 25% zoom. |
| `node --input-type=module` with the extracted `checkWebM` and simulated media | All 12 cases passed. Playback continued to the test in two cases. Seven skipped. Three failed as required. |
| `node node_modules/typescript/bin/tsc --noEmit`, `npm.cmd run lint` | Both passed twice. |
| `git diff --check -- site tests`, `git diff --exit-code -- src scripts` | Both passed. |

**Unverified** — A separate jsdom display assertion returned `none` before attribute removal, even for a simulated open popover.
jsdom has no native `showPopover`. It compares default and site rules in one specificity map (`node_modules/jsdom/lib/jsdom/living/css/helpers/computed-style.js:71-75,115-129`).
[The browser cascade](https://www.w3.org/TR/css-cascade-5/#cascade-sort) gives normal site declarations priority over normal browser defaults.
The builder checks cannot prove painted frames, actual box sizes, browser playback or resize timing.

Deviations: I changed the 017 resize test after identifying the separate clock race. The failed assertion preceded Restore.

Worked around: Windows PowerShell could not subscribe to the media failure event. I checked installed decoders and playback progress separately.

Hindsight: A WebM container check can pass on a machine with no VP9 decoder.

## Handoff

- **Branch and head** — `spec-018-demos` at `b1a8b86`. No commit, push or deploy.
- **Done** — Round 1 findings 1, 2, 4, 7, 8, 10, 11 and 13. Round 2 changes for the four failures above. Lint and TypeScript passed.
- **Not done** — Lead verification after Round 2, finding 14, updated visual comparison and owner preview. I did not run esbuild, Vite, Vitest or Playwright.
- **Files touched** — `site/{README.md,build-page.ts,checks.ts,generate-castlewars.ts}`, `site/src/{expand.ts,site.css}`, `site/src/demos/{index,castlewars,crawler,insider,instacad,pentimento}.ts`, `site/src/demos/{castlewars,insider,instacad,pentimento}.css`, deleted `site/src/demos/motion.ts`, `tests/unit/site/{checks,castlewars-frames}.test.ts`, `tests/site-e2e/{castlewars,demos-frame,insider,instacad,pentimento,requests}.spec.ts`, `tests/site-e2e/layout-reads.ts` and this report.
- **Round 2 files** — `site/src/{expand,main,windows}.ts`, `site/src/site.css`, `site/src/demos/{castlewars,instacad,pentimento}.css`, `tests/site-e2e/{castlewars,expand,instacad}.spec.ts` and this report.
- **Next step** — The lead repeats Firefox `icons.spec.ts:36`, Chromium 761 `castlewars.spec.ts:368`, WebKit `instacad.spec.ts:419` and WebKit `expand.spec.ts:488`. Record the WebM result or exact skip reason. Check Firefox demo resume and the reduced-motion frame. Run `npm test`, `npm run site:build`, `npm run site:e2e:all` and `npm run e2e` with the fixture.
- **Method** — `spec-driven` step 5, `ponytail`, `better-ui` and `ste`.

## Lead verification (Claude, 2026-12-14)

**observed**, on the uncommitted tree that this commit records:

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 70 passed |
| Build and size | fixture `site:build` | Pass; static JS and CSS 12,882 bytes gzip; no shared `motion` chunk |
| Round 1, all browsers | `npm run site:e2e:all`, twice | 932 passed; then 931 passed, 4 failed (3 real regressions, sent back as round 2) |
| Round 2, the 4 tests alone | `--repeat-each=5` | Firefox icons 5/5, Castle Wars 761 px 5/5, WebKit Expand 5/5; WebKit "Try again" 5/5, WebKit WebM skipped 5/5 |
| Round 2, all browsers | `npm run site:e2e:all`, twice | 937 passed, 0 failed; then 936 passed, 1 failed |
| The 1 failure | `expand.spec.ts:117` Firefox, `--repeat-each=15` | 15 passed. The error was `browserContext.close: Protocol error (Browser.removeBrowserContext)` at test teardown, not an assertion. **Inferred:** a Firefox or Playwright fault |
| Look after the fixes | 1440 × 900 screenshots, light and dark, pixel diff with the images from before the fixes | Castle Wars, Pentimento, InstaCAD, Insider identical. Crawler: a sub-pixel text shift from the flex layout, same look by eye |
| Live site code | `git diff --stat origin/main -- src scripts` | Empty |

Two WebKit tests skip on this PC: the media request check (Playwright reports no media request) and the WebM
fallback (no VP9 decoder in this Windows WebKit). Chromium and Firefox run both. **Unverified:** real Safari.

## Lead fixes after Codex round 2 (Claude, 2026-12-14)

Changes: `site/src/expand.ts` (visibility check), `site/src/gestures.ts` (expanded demo buttons ignore a mouse press that
moves), `site/generate-castlewars.ts` (row filter), tests in `expand.spec.ts` and `castlewars-frames.test.ts`.

`castlewars.spec.ts` "a late stylesheet and a held PNG" timed out in WebKit at the `load` event in one full run and
in 2 of 20 repeats. **Inferred:** WebKit can wait for the still that the test held until after `load`. The test now
holds that still only in Chromium and Firefox. WebKit then passed 60 of 60.

| Check (observed) | Result |
|---|---|
| `npm run lint` | Pass |
| `npx vitest run` | Whole repo passes, see build-T7 |
| Fixture `site:build` | Static JS and CSS 12,965 bytes gzip |
| Pre-input JS and CSS in the browser | 21,605 bytes at 1280 × 800; 19,503 at 390 × 844 (limit 27 KiB) |
| `npm run site:e2e:all`, final tree | 947 passed, 232 skipped (tests for another browser or screen, and the two WebKit media skips), 0 failed |
| `git diff --stat origin/main -- src scripts` | Empty: live site code unchanged |
