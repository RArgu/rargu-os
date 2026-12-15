# Spec 018: Codex implementation review, round 1

- Reviewer: Codex CLI, model gpt-6.2-sol, effort high, read-only sandbox, 2026-12-14. Range `0b2ff3e..b1a8b86`.
- Prompt: `C:/Users/rodri/AppData/Local/Temp/claude/s/502583715446/scratchpad/rev018.prompt.md` (kept below as a summary): review the diff against spec 018, find unmet requirements, weak tests, lost behavior, bugs and excess code.

## Output (verbatim)

**Verdict — Changes required before approval.** I reviewed `git diff 0b2ff3e..HEAD` and the six build reports. Browser behavior and visual parity are **Unverified** in this review.

1. **High · derived. One failed shared chunk can disable all five demos until reload.** The built entries all import the same `motion` URL. Retry changes the entry URL and stylesheet URL, leaving the failed dependency in the browser’s module map. The R3.c test uses a module with no imports. **Fix.** Pass the sheet’s existing motion query to the demos and test Retry against the built entries. [Built Castle Wars entry](C:/Users/rodri/Documents/Projects/rargu-os/dist-site/assets/castlewars-BPM1C2LK.js:1), [loader](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:69), [retry test](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/demos-frame.spec.ts:195).

2. **Med · derived. Tab can stall in an expanded window while its demo loads.** The focus trap includes controls with layout boxes even when `visibility: hidden` prevents focus. It cancels native Tab and tries to focus a hidden control. **Fix.** Exclude invisible controls from the trap and test Tab while the first draw is held. [Focus trap](C:/Users/rodri/Documents/Projects/rargu-os/site/src/expand.ts:9), [Tab handler](C:/Users/rodri/Documents/Projects/rargu-os/site/src/expand.ts:135), [loading styles](C:/Users/rodri/Documents/Projects/rargu-os/site/src/site.css:424).

3. **Med · derived. A visitor can Tab past Pause or Replay while the chunk loads.** Both controls appear before the project links. If focus has reached the last link, the next Tab leaves the window. The test releases these two chunks while focus is still on the window itself. **Fix.** Put the controls after the links in DOM order and keep their visual position in the bar. Release the held chunks while the last link has focus. [R9](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/spec.md:87), [markup](C:/Users/rodri/Documents/Projects/rargu-os/site/build-page.ts:272), [Tab test](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/demos-touch.spec.ts:240).

4. **Med · observed. The stills lose the accessible InstaCAD transcript and Insider chart summary.** Today both descriptions are in the initial HTML. The port puts them inside templates, so only the short image descriptions are available before mount or after a load failure. **Fix.** Keep the full descriptions in the initial HTML and reference them from the still and the live element. [Current transcript](C:/Users/rodri/Documents/Projects/rargu-os/scripts/sheet-content.ts:369), [current summary](C:/Users/rodri/Documents/Projects/rargu-os/scripts/sheet-content.ts:344), [ported descriptions](C:/Users/rodri/Documents/Projects/rargu-os/site/build-page.ts:207), [template](C:/Users/rodri/Documents/Projects/rargu-os/site/build-page.ts:281).

5. **Med · derived. A failed InstaCAD poster blocks a playable recording.** A rejected poster decode removes the video and Run button. Today Run works independently of the poster request. **Fix.** Keep the still as the poster fallback and leave Run available. Test with only the poster request blocked. [Ported poster decode](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/instacad.ts:165), [loader cleanup](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:86), [current Run path](C:/Users/rodri/Documents/Projects/rargu-os/src/sheet/demos/instacad.ts:93).

6. **Med · derived. A mouse drag can activate a demo button in an expanded window.** Expand bypasses both movement tracking and click cancellation. A drag that starts and ends inside Pentimento’s Run button can start the sketch. **Fix.** Apply the same mouse movement limit to expanded demo buttons and test a 40 px move that stays inside Run. [Pointer handler](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:71), [click filter](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:204), [R5](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/spec.md:83).

7. **Med · observed. The Castle Wars build accepts PNGs with unreadable pixels.** In a read-only Node probe, I corrupted the wizard’s pixel stream and recomputed its checksum in memory. `inflateSync` rejected it, but `checkFrames` passed. **Fix.** Inflate the `IDAT` data with Node’s zlib and validate the scanlines for the exported format. Add the checksum-correct failure to the unit test. [PNG check](C:/Users/rodri/Documents/Projects/rargu-os/site/generate-castlewars.ts:93), [corruption test](C:/Users/rodri/Documents/Projects/rargu-os/tests/unit/site/castlewars-frames.test.ts:115).

8. **Med · derived. Pentimento can force layout on every line, outside the test counter.** It changes the log text and immediately sets `scrollTop`. The setter can force layout to clamp the offset, and the counter wraps only getters. **Fix.** Let the log follow the last line with CSS. Include scroll setters in the pan check. [Sketch tick](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/pentimento.ts:81), [layout counter](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/layout-reads.ts:13).

9. **Med · observed. The drag test bypasses a reported layout budget failure.** The lead measured seven layouts against a limit of five. The revised test holds every demo chunk, so it skips the case that failed. **Fix.** Restore a drag case with the demos running and measure it against the existing limit. [Lead report](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/build-T5.md:91), [drag test](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/windows.spec.ts:73).

10. **Med · derived. Castle Wars hides the still when a sprite fails.** A failed decode resolves `mount`, and the loader marks the demo ready. The test expects `.demo-ready` in the error state, even though R3 says to keep the still after a failed load. **Fix.** Keep the still visible beside Retry until all six sheets decode. Assert that in the failed-image test. [Sprite error](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/castlewars.ts:129), [still swap](C:/Users/rodri/Documents/Projects/rargu-os/site/src/site.css:424), [failed-image test](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/castlewars.spec.ts:443).

11. **Low · derived. The Alt+Down test can pass without measuring the new control.** It places InstaCAD’s left-side Run button near the right-edge minimap at 100% zoom. The window then extends beyond the free view, which makes `reveal` move the camera before it checks the control. **Fix.** Zoom out and assert that the whole window fits while only the focused control crosses the minimap after the move. [Test setup](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/demos-frame.spec.ts:450), [reveal conditions](C:/Users/rodri/Documents/Projects/rargu-os/site/src/windows.ts:117).

12. **Low · derived. Abort skips cleanup during a pending mount.** The abort listener knows only about ready demos. An unfinished mount can keep its listeners or observer until it settles, and the aborted path leaves the inserted nodes and stylesheet. **Fix.** Register cleanup for each load attempt before the first `await`. Use it for abort and failure. [Load attempt](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:53), [abort listener](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:120), [Insider observer](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/insider.ts:197).

13. **Low · observed. The loader keeps an unused lookup and an unused mount argument.** It only iterates the registry values, and none of the five demos uses `ctx.stop`. **Fix.** Use an array of update functions. Drop `stop` from the mount context when passing the motion query. [Registry and mount contract](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:5), [registry iteration](C:/Users/rodri/Documents/Projects/rargu-os/site/src/demos/index.ts:122).

14. **Low · Unverified. Firefox and WebKit execution is missing from the recorded T5 verification.** The report lists `site:e2e:all --list` for discovery and records full Chromium runs. T5 requires execution of `site:e2e:all`. **Fix.** Run the full suite and record the results by browser. [T5 task](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/tasks.md:46), [discovery results](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/build-T5.md:53), [lead results](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/018-live-demos/build-T5.md:95).
## Dispositions (lead, checked against the files)

| # | Disposition | Reason (observed unless marked) |
|---|---|---|
| 1 | Accepted | `dist-site/assets/motion-CKfo2c9X.js` is a shared chunk; every demo entry imports it, and Retry changes only the entry and CSS URLs. Fix: no shared chunk between demos (inline the two `motion.ts` lines), and a build check that a demo entry imports nothing. |
| 2 | Accepted | `site/src/expand.ts:9-20` `stops()` keeps `visibility: hidden` controls (`site/src/site.css:424`), and Tab calls `focus()` on one. Fix: skip controls that `checkVisibility({ visibilityProperty: true })` rejects. |
| 3 | Owner | Today's site also puts Pause and Replay in the bar, before the links (`scripts/sheet-content.ts:442`); the port keeps that. R9's "after the window's links" was written for demo-area controls. Erratum or code change: owner decision. |
| 4 | Accepted | The InstaCAD steps and the Insider summary are only inside the `<template>` (`site/build-page.ts:207`), so a visitor with a screen reader gets only the still's short `alt` before mount or after a failure. Fix: keep each long description in the page outside the template and point the still and the live element at it. |
| 5 | Rejected | A failed poster is a failed load under R3: the frame keeps the still and shows Retry, which fetches it again. A failed same-origin image with a working video is a rare case, and Retry covers it. |
| 6 | Rejected | R5 separates a pan or drag from a press. An expanded window has no pan or drag, so a mouse press follows the browser's own click rule, like every other button in that window. |
| 7 | Accepted | R2 says the build fails when a PNG "does not parse". Fix: inflate the IDAT data with `node:zlib` and check the length for the image size; add the checksum-correct case to the unit test. |
| 8 | Accepted | `pentimento.ts:81` sets `scrollTop` after a text change; the setter forces layout on each 550 ms line while seen (R4). Fix: let CSS keep the end of the log in view, and count `scrollTop` and `scrollLeft` setters in `layout-reads.ts`. |
| 9 | Owner | The lead changed `windows.spec.ts:73` to hold the demo chunks after it measured 7 layouts under load (build-T5). The extra layouts come from demo writes, which R4 allows, and Go/no-go 3 checks reads and Long Tasks with demos running. Spec-driven says a change to what a check measures goes to the owner: asked at the preview. |
| 10 | Accepted | Castle Wars resolves `mount` when a sprite fails and shows its own Retry (`castlewars.ts:129-135`), so the frame hides the still. Fix: `mount` rejects; the frame's Retry loads a fresh module, which fetches the PNGs again. Deletes Castle Wars' own Retry. |
| 11 | Accepted | Test setup: make the whole window fit, so the check measures the control box and not a window reveal. |
| 12 | Rejected | The loader's signal aborts only when the sheet is torn down (page unload and tests); a pending mount there has no visible effect. |
| 13 | Accepted | Registry as an array; drop the unused `ctx.stop` from `mount`. |
| 14 | Accepted | `npm run site:e2e:all` runs in this T7 step; results in build-T7. |

# Round 2 (last round)

- Reviewer: Codex CLI, model gpt-6.2-sol, effort high, read-only sandbox, 2026-12-14. Range `b1a8b86..54a733c`.

## Output (verbatim)

**Verdict — Changes required.** Six accepted findings are closed and two are partly closed. Native browser behavior is **Unverified** in this review.

## Accepted findings

| # | Status | Evidence |
|---|---|---|
| 1 | **Closed** | **Observed.** The lead’s build reports no shared motion chunk. The build check rejects static imports from demo entries. `docs/specs/018-live-demos/build-T7-fixes.md:189`, `site/checks.ts:26`, `tests/unit/site/checks.test.ts:108` |
| 2 | **Partly** | **Derived.** The new test covers Tab before and after the first draw. The fix requires `checkVisibility()`, which the Expand setup never checks. `site/src/expand.ts:18`, `site/src/expand.ts:35`, `tests/site-e2e/demos-frame.spec.ts:195` |
| 4 | **Closed** | **Observed.** The still and live element share each description. The page writes both descriptions outside the templates. `site/build-page.ts:219`, `site/build-page.ts:243`, `site/build-page.ts:296` |
| 7 | **Partly** | **Observed.** An in-memory `node --input-type=module -` probe passed `checkFrames` with a valid checksum and illegal PNG filter byte `5`. The check validates the inflated length only. Validate the expected PNG format and each row’s filter byte. `site/generate-castlewars.ts:106` |
| 8 | **Closed** | **Observed.** Pentimento no longer writes `scrollTop`. CSS keeps the newest line in view, and the layout counter checks both scroll setters. `site/src/demos/pentimento.ts:83`, `site/src/demos/pentimento.css:67`, `tests/site-e2e/layout-reads.ts:16` |
| 10 | **Closed** | **Observed.** A failed sprite rejects mount. The frame keeps the still and offers Retry. The test checks the still, both fresh URLs and all six decodes. `site/src/demos/castlewars.ts:149`, `site/src/demos/index.ts:79`, `tests/site-e2e/castlewars.spec.ts:446` |
| 11 | **Closed** | **Derived.** The test proves the moved window fits and its center clears the map. It also proves Run would cross the map without a camera move. `tests/site-e2e/demos-frame.spec.ts:499`, `site/src/windows.ts:117` |
| 13 | **Closed** | **Observed.** The loader uses an array of update functions and calls `mount(area)` without `ctx.stop`. `site/src/demos/index.ts:5`, `site/src/demos/index.ts:79`, `site/src/demos/index.ts:122` |

## Rejected findings

- **5 — Partly holds. Derived.** R3 supports keeping the still and offering Retry after poster decode fails. R1 still calls for parity. The old Run path can play a healthy recording with a failed poster. `docs/specs/018-live-demos/spec.md:79`, `site/src/demos/instacad.ts:166`, `src/sheet/demos/instacad.ts:93`
- **6 — Does not hold. Derived.** R5 says the button must also stay inactive after a mouse press and move. Expand bypasses both movement tracking and click cancellation. `docs/specs/018-live-demos/spec.md:83`, `site/src/gestures.ts:71`, `site/src/gestures.ts:204`
- **12 — Holds for the current site. Derived.** The only abort call is in the synchronous startup error handler. The demo loader starts from a later load timer. The lead’s page-unload explanation does not match the code. `site/src/main.ts:264`, `site/src/demos/index.ts:147`

## New findings

1. **Medium · Observed — Tab breaks if popovers work but `checkVisibility()` is absent.** An in-memory Node probe opened the dialog, canceled Tab and threw `el.checkVisibility is not a function`. **Fix.** Keep the layout-box check and use computed `visibility` to exclude hidden controls. `site/src/expand.ts:18`, `site/src/expand.ts:145`
2. **Medium · Derived — A broken shipped WebM can skip its own fallback test.** The probe uses the shipped file and treats decode errors or five seconds without progress as reasons to skip. An HTTP 200 only proves the file was served. **Fix.** Probe decoder support with an independent known-good VP9 clip. Require the shipped file to play when the probe succeeds. `tests/site-e2e/instacad.spec.ts:369`, `tests/site-e2e/instacad.spec.ts:384`, `tests/site-e2e/instacad.spec.ts:426`
3. **Low · Derived — Castle Wars Retry loses choices made during loading.** A visitor can choose Walk or Pause before a sprite fails. Retry replaces the controls and starts from Idle with Pause cleared. The old Retry kept both settings. **Fix.** Keep the animation and pause settings on the window across attempts. `site/src/demos/index.ts:87`, `site/src/demos/castlewars.ts:125`, `site/src/demos/castlewars.ts:148`, `src/sheet/demos/castlewars.ts:185`
4. **Low · Observed — WebKit skips the request assertion when the expected request is absent.** The earlier playback and source checks can still fail. Missing request telemetry itself triggers the skip. **Fix.** Check requests at the preview server so the assertion can distinguish a missing request from missing Playwright telemetry. `tests/site-e2e/instacad.spec.ts:179`, `tests/site-e2e/instacad.spec.ts:201`
5. **Low · Derived — The Restore tests can miss a lost window box before `toggle`.** The restore helper waits for `popover` removal, and the icon test waits for an animation frame. The live-state guard protects a reopened popover, but neither test forces a reopen before the close event. **Fix.** In one page task, Restore, check the closed window’s box and focus with `popover` still present, then reopen. Check that the queued event leaves it open. `site/src/expand.ts:88`, `site/src/site.css:221`, `tests/site-e2e/expand.spec.ts:56`, `tests/site-e2e/icons.spec.ts:51`
## Dispositions (lead)

| Item | Disposition | Reason and result (observed unless marked) |
|---|---|---|
| Finding 2 and new 1, `checkVisibility` | Accepted, fixed | `expand.ts` now uses the layout box and computed `visibility`. |
| Finding 7, row filter | Accepted, fixed | `generate-castlewars.ts` rejects a row filter above 4; unit case "filter". |
| Rejected 5, poster | Stays rejected | R3 asks for the still and Retry after a failed load. This differs from today, where Run works without a poster. Reported to the owner at the preview. |
| Rejected 6, expanded drag | **Round 1 rejection was wrong.** Accepted, fixed | Measured with a 40 px drag inside Pentimento's Run in an expanded window: today's site 0 clicks, new site 1. `gestures.ts` now cancels that click. The test in `expand.spec.ts` fails on the old code in Chromium, Firefox and WebKit and passes now. |
| Rejected 12, abort | Stays rejected, reason corrected | The signal aborts only in the startup error handler (`main.ts:264`), before any demo load starts. The round 1 reason (page unload) was wrong. |
| New 2, WebM probe | Rejected | Chromium and Firefox run the same test on the shipped WebM with no skip, so a broken file fails there. |
| New 3, choices lost on Retry | Rejected, reported | After a failed sprite, Retry starts again at Idle. Rare, and the visitor can choose again. A small difference from today; reported to the owner at the preview. |
| New 4, WebKit request skip | Rejected | Chromium and Firefox assert the request. |
| New 5, Restore gap | Accepted | New test in `expand.spec.ts`: after Restore and before the close event the window keeps its box and focus, and a reopen in that gap stays open. Passes in all browsers. |

The fixes after round 2 have no further Codex review (two rounds at most). The lead's tests above cover them.
