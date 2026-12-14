# Spec 017 implementation review (Codex), round 1

- CLI: `codex exec` on PATH (`/c/Users/rodri/AppData/Roaming/npm/codex`, codex-cli 0.177.4), model `gpt-6.3-astra`
  (CLI default; the session log names it), effort high, sandbox read-only (`windows.sandbox="elevated"`),
  `--ephemeral`, `--ignore-user-config`
- Session id: 01a27362-e1f9-7492-b3c1-9051e62b5ed3 · tokens: 149,029 · date: 2026-12-14
- Reviewed: `git diff main...spec-017-sheet` at HEAD `bc24d23`, with the spec, tasks, build reports T1 to T10 and the
  lead's ponytail review.
- Prompt: correctness, security, spec drift, accessibility, performance, missing tests; standard questions (a), (b),
  (c), (e); findings by severity with path:line, a failing case and a fix; "Ready for the owner preview?".
- Note: `docs/specs/README.md` still names `gpt-6.1-sol` and a Mac CLI path as the critic (stale since spec 016).

## Dispositions (lead, 2026-12-14)

Each High and Medium finding was checked against the files. Cost: S = a line or a test, M = a new rule, L = a new
mechanism. No finding is L.

| # | Sev | Finding | Disposition | Cost |
|---|---|---|---|---|
| 1 | High | A still press on a phone bar in the edge zone scrolls the sheet and moves the window | **Accepted.** `gestures.ts:84-109`: a bar press on touch holds at once; `windows.ts:132-144` scrolls in the edge zone with no movement; the phone start puts the bar 16 px under the free view's top. Fix: start edge scrolling only after the press moves past the tap limit; test a still press at the phone start view | S |
| 2 | Med | Home or Alt + arrows can move the focused window out of view | **Accepted.** `windows.ts:44-50,109-120` never reveals after a keyboard move. Fix: reveal the window when a keyboard move or Home puts it outside the free view; keep the camera when it stays in view; test from 5,000 px away | S |
| 3 | Med | `measure-phone.ts` takes its refresh interval from idle frames, so 30 fps can pass | **Accepted.** Fix: the gate uses 16.7 ms (60 Hz, as the spec says); the idle interval is printed only, and a run fails when it is not about 16.7 ms; a unit test for `misses()` | S |
| 4 | Med | `measure-phone.ts` accepts an Expand with no transition | **Accepted.** Fix: before timing, record reduced motion and View Transition support; count transitions without reading geometry; a run with no transition fails, or is reported apart when reduced motion is on | S |
| 5 | Med | A second finger in an active live area joins the sheet's pinch | **Accepted.** `gestures.ts:94-95` skips `inApp` for the second contact (R13 rule 3). Fix: check `inApp` for every contact; add the mixed case to `touch.spec.ts` | S |
| 6 | Med | The build size check skips an immediate dynamic import, classic scripts and inline code | **Partly, no change.** The page has no classic or inline script. `tests/site-e2e/requests.spec.ts` sums the files the page really loads before the first input, so an immediate dynamic import is counted there (Go/no-go 2 names both checks). A rule for inline code would guard a case nothing produces. Logged | — |
| 7 | Med | `/resume` serves the sheet in the preview instead of a 404 (R11) | **Accepted.** `site/vite.config.ts` has the default `appType` (`spa`), which falls back to `index.html`. Fix: `appType: "mpa"`; test the status of a navigation to `/resume` | S |
| 8 | Med | A build that fails the email scan leaves `dist-site/` for a separate `site:preview` | **Accepted.** `site/checks.ts:94-101` throws after Vite wrote the output. Fix: delete `dist-site/` when a check fails; unit-test it | S |
| 9 | Low | R16.a (distant stills not requested, decode in 2 s) has no test | Logged, no change | — |
| 10 | Low | R4 names `content/private/email.json`; the code reads `email.local.json` | Logged, no change (a spec wording slip; the code follows spec 015) | — |
| 11 | Low | The import lint rule checks path spelling, not the resolved path; `tools/` is not in it | Logged, no change | — |
| 12 | Low | The focus-contrast test skips the minimap and the phone panel's hidden controls | Logged, no change | — |
| 13 | Low | Missing `stack` and `links` pass the project loader | Logged, no change | — |
| (e) | — | `expand.ts:63` swallows every `transition.ready` rejection | Logged, no change: the fallback is the instant state, which the user still gets | — |
| — | — | Disagrees with the lead's ponytail finding 3 (Vite manifest) | **Agreed.** The manifest file would ship in `dist-site/` (R1.c). The lead's finding 3 is withdrawn | — |

Also accepted from the lead's review (`spec-017-ponytail-review.md`): 1 (rotation while expanded) and 2 (unused email
helpers).

## Codex output (verbatim)

# Spec 017 implementation review — round 1

**Verdict: fix the phone drag, keyboard focus, and performance measurement issues before the owner preview.**

The branch builds a separate static sheet with a JavaScript camera, movable windows, a minimap, and top-layer Expand and Restore. It preserves the existing deployment.

**Observed.** I reviewed `main...spec-017-sheet` at `bc24d23`, the approved spec, tasks, verification reports, and the lead’s review. I also ran read-only Node checks against the source modules with synthetic inputs. I changed no files and made no network, browser, device, or deploy calls.

I assumed one visitor, one tab, nine windows, and the approved desktop and phone sizes.

## High

### 1. A stationary press moves a window on the phone

`site/src/gestures.ts:84–109`  
`site/src/windows.ts:132–144,167–171`  
`site/src/camera.ts:58–62`

**Observed.** A press on a title bar starts the hold immediately. The frame loop starts edge scrolling whenever the pointer is inside the 56 px edge zone. It requires no pointer movement.

The phone start view puts the first bar inside that zone.

I reproduced this with `node --input-type=module`, jsdom, and the actual gesture, camera, and window modules.

| Measurement | Before press | After 200 ms without movement |
|---|---:|---:|
| CastleSiege sheet Y | 100 | −89.1 |
| Camera Y | 28.3 | 137.5 |
| CastleSiege screen Y | 86 | 86 |

**Derived failure.** On a 390 × 844 phone, hold the CastleSiege bar briefly and release. The window stays under the finger, but the other windows and the grid move approximately 109 px. CastleSiege has changed its sheet position without a drag.

This defeats D2 and makes the first phone interaction misleading.

The drag tests deliberately position the bar away from the edges. The measurement script also pans the sheet before both drag actions.

`tests/site-e2e/windows.spec.ts:18–43`  
`scripts/measure-phone.ts:230–236`

**Fix.** Record the grab on press. Start edge scrolling only after the pointer moves enough to establish a drag. Add a stationary press test at the actual phone start view. Check both the camera and window coordinates.

## Medium

### 2. Home can leave keyboard focus offscreen

`site/src/windows.ts:57–100,109–120`  
`tests/site-e2e/keyboard.spec.ts:129–160`

**Observed.** The window becomes visible on `focusin`. Home changes its coordinates without checking whether the focused control remains visible.

I reproduced this with the generated fixture page and the actual window module in Node.

- Move CastleSiege 5,000 sheet px right.
- Navigate to it and focus its Home button.
- Press Home.

The window’s screen X changed from 425 to −4,575. Its Home button retained focus.

**Derived failure.** A keyboard visitor loses the visible focus indicator and can continue operating an invisible window. Repeated Alt + arrow movements can cause the same result.

The existing keyboard test moves only 24 px and requires an unchanged camera. `panel.spec.ts:135–138` also requires the camera to stay still after 32 keyboard movements.

This conflicts with R17’s intent.

**Fix.** After a keyboard move or reset, reveal the focused window if it leaves the free view. Preserve the camera when the window remains visible. Test Home from 5,000 px away and repeated Alt + arrow movements.

### 3. The phone measurement can pass at half the required refresh rate

`scripts/measure-phone.ts:47–59,159–176,218–243`  
`docs/specs/017-new-sheet/spec.md:71,339–342`

**Observed.** The script uses the median idle interval as its definition of one refresh. It accepts any positive interval.

I ran the script’s `misses()` function with identical synthetic frame timestamps.

| Frame timestamps | Calibration | Reported misses |
|---|---:|---:|
| 0, 33.4, 66.8 ms | 16.7 ms | 2 |
| 0, 33.4, 66.8 ms | 33.4 ms | 0 |

**Derived failure.** If Chrome delivers frames at 30 fps during both calibration and measurement on the 60 Hz phone, the script reports a perfect run. The visitor sees every second refresh missed.

**Fix.** Use the specified 16.7 ms interval for the 60 Hz gate. Keep the idle measurement as a diagnostic. Reject a run whose calibration does not match the required display mode.

Commit a unit test for this case and the 100 ms cutoff.

### 4. The phone measurement accepts an Expand that never animates

`scripts/measure-phone.ts:61–73,133–157,201–208`  
`site/src/expand.ts:48–68`

**Observed.** The measurement checks the final popover state and the absence of `.resizing`. It never checks whether a transition started.

I passed its `failure()` function a closed window followed by an immediately open window with `resizing: false`. The function returned success.

**Derived failure.** Remove the transition call while keeping `showPopover()`. All six Expand and Restore measurements can pass with zero missed refreshes. The visitor sees an instant jump.

Reduced motion also gives a valid instant result, so the measurement must identify that setting.

**Fix.** Before timing, verify the motion preference and transition support. Count transition starts and completions without reading geometry. Report an instant fallback separately from the animated performance result.

### 5. A second finger on an active app can zoom the sheet

`site/src/gestures.ts:69–105,129–134`  
`site/src/live.ts:4–12`  
`tests/site-e2e/touch.spec.ts:125–145`

**Observed.** `inApp(e)` runs only for the first contact. A second contact can enter the sheet’s pinch calculation even when it starts inside an active, same-document canvas.

I reproduced this with Node and jsdom.

| Action | Camera |
|---|---|
| First finger pans the sheet | `{x: 20, y: 0, z: 1}` |
| Second finger moves inside the active canvas | `{x: 10, y: -50, z: 1.5}` |

**Derived failure.** The visitor touches the active app while another finger remains on the sheet. The sheet zooms unexpectedly. R13 touch rule 3 gives that contact to the app.

This affects the contract for 018 and 019. The shipped 017 still pictures do not expose this path.

**Fix.** Check app ownership before admitting each contact to the sheet gesture. Add the mixed-contact case to the existing canvas fixture.

### 6. The build size check can pass with more than 27 KiB of initial JavaScript

`site/checks.ts:21–35,75–90`  
`tests/unit/site/checks.test.ts:37–62`

**Observed.** The check follows static module imports. It ignores classic scripts, inline code itself, and dynamic imports executed immediately.

I ran the actual size function with an in-memory file reader and a synthetic 34,646-byte gzip asset.

| Initial loading method | Counted bytes |
|---|---:|
| External module | 34,646 — rejected |
| External classic script | 0 — accepted |
| Immediate dynamic import | 0 — accepted |
| Inline style of the same size | 0 — accepted |

The unit fixture at `checks.test.ts:48` executes `import("./lazy.js")` immediately and expects its bytes to be excluded.

**Derived failure.** An entry module that immediately imports a large chunk passes `site:build` despite loading that chunk before the first input.

The request test provides a second check for external assets. It cannot count inline code from its script and stylesheet responses.

**Fix.** Define the build check around the supported initial loading methods. Count inline code and classic scripts, or reject unsupported loading methods. Put the lazy import in the test behind an actual user action.

This is separate from the lead’s suggestion to simplify the import parser.

### 7. The Resume link opens the sheet again

`site/vite.config.ts:6–13`  
`site/build-page.ts:131–136`  
`tests/site-e2e/panel.spec.ts:178–181`

**Observed.** R11 specifies a 404 response for `/resume` in the preview. The Vite configuration leaves the default `appType` unchanged.

The installed Vite code defaults to `spa`, installs the HTML fallback in preview, and rewrites unmatched HTML requests to `/index.html`.

`node_modules/vite/dist/node/chunks/dep-Dm0c1Wj2.js:35005–35008,48470–48477,48694`

**Derived failure.** The visitor follows Resume and gets a second copy of the sheet at `/resume`. The test checks only the link’s `href`.

**Fix.** Set `appType: "mpa"` in the new configuration. Test the response status for an HTML navigation to `/resume`.

### 8. A rejected build can still serve the rejected email

`package.json:17–18`  
`site/checks.ts:10–19,94–101`

**Observed.** Vite writes `dist-site/` before the email scan runs. A failed scan throws but leaves the output in place. The standalone preview command serves that directory without checking it.

**Derived failure.** Plant the fixture address in a public file, run `site:build`, then run `site:preview` separately. The build fails as required, but the preview can serve the rejected file.

The Playwright command uses `&&`, so its normal startup avoids this case. A separate preview command does not.

**Fix.** Prevent preview of rejected output. At minimum, run the checks before starting `site:preview`. A stronger solution publishes the build directory only after the checks pass.

**Unverified.** I found no evidence that the current output contains the owner’s address.

## Low

### 9. R16.a has no test

`docs/specs/017-new-sheet/spec.md:230–231`  
`tests/site-e2e/page.spec.ts:90–118`  
`tests/site-e2e/requests.spec.ts:13–42`

**Observed.** The tests check image attributes, file sizes, and allowed requests. They do not check the 3,000 px distance or the two-second decode deadline.

At the 1280 px start view, the rightmost window ends at approximately screen X 3,025. None of the nine home windows is 3,000 px beyond the viewport.

**Fix.** Move one window far away in the initial test fixture. Verify that its still has no request on load. Pan to it and time `decode()`.

### 10. The default email filename differs from R4

`docs/specs/017-new-sheet/spec.md:80`  
`site/build-page.ts:225`  
`scripts/email-parts.ts:6–9`  
`README.md:117–120`

**Observed.** R4 names `email.json`. The shared reader and the existing owner documentation use `email.local.json`.

**Derived failure.** A build machine configured from R4 alone can omit the Email link and skip the scan.

**Fix.** Correct R4 to match the established local filename. Keep `DPOS_EMAIL` as the override.

### 11. The import rule checks path spelling

`.eslintrc.cjs:2–5,17–32`

**Observed.** I ran `ESLint.lintText()` in memory. It rejected the ordinary forbidden imports. It accepted a relative path that resolves from `site/build-page.ts` into the old `src/` directory. It also accepted a `tools/` import.

No forbidden import appears in the current runtime.

**Fix.** Check normalized relative destinations. Include `tools/` in the restriction. Preserve the allowed imports from `site/src/`.

### 12. The contrast test skips some focusable controls

`tests/site-e2e/keyboard.spec.ts:25–48,123–125`  
`site/src/site.css:734–737,793–845`

**Observed.** The expected Tab sequence ends at Fit. It excludes the minimap and the phone panel controls that are hidden when the test collects its list.

The minimap test checks keyboard movement but does not measure its focus contrast.

**Fix.** Include the minimap. Open the phone panel and check its controls in both themes. Check Restore and Done where those controls exist.

### 13. Missing list fields pass project validation

`site/build-page.ts:82–89`  
`tests/unit/site/build-page.test.ts:24–30`

**Observed.** I supplied the loader with otherwise valid synthetic frontmatter that omitted both `stack` and `links`. It returned two empty lists.

R1.b requires a missing field to stop the build. The test covers only `summary`.

**Fix.** Require both keys and permit explicit empty lists. If the owner intends those fields to remain optional, document that exception in R1.b.

## Acceptance coverage

**Observed from the source and reports.** A reported pass below refers to the lead’s runs. I did not rerun Playwright.

| Requirement | Review result |
|---|---|
| R1.a–c | Build and output checks exist. The checkout path with spaces remains unverified. See finding 13. |
| R2.a | Ordinary forbidden imports fail lint. See finding 11. |
| R3.a–b | Covered with JavaScript disabled and an injected startup exception. |
| R4.a–c | Four address forms, runtime link, and missing-file behavior have coverage. See findings 8 and 10. |
| R5.a | The request audit covers the main interactions. It does not exercise every gesture and control. |
| R6.a–f | Covered, including a real distant drag for Fit and native scroll positions. |
| R7.a–b | Layout counters and Chromium layout budgets have dedicated tests. |
| R8.a | Grid position, repetition, and scale have tests at the specified coordinates. |
| R9.a–g | The named cases have tests. The initial stationary hold is absent. |
| R10.a–d | Covered, including rotation, simulated browser bars, and a distant window. |
| R11.a–d | Navigation, marking, reset, and folding have tests. See finding 7. |
| R12.a | Covered at the required desktop and phone sizes. |
| R13.a–g | The iframe and canvas fixtures cover the main paths. See finding 5. |
| R14.a–g | Covered with the recorded Chromium limitation for R14.b. Additional gaps appear below. |
| R15.a–c | Motion changes and chip contrast have checks. The current colored chips use the new palette. |
| R16.a–b | R16.b has coverage. R16.a is absent. |
| R17.a–c | Named regions and Tab order have coverage. See findings 2 and 12. |
| R18.a | Correctly deferred until owner acceptance. |
| R19.a | The lead reports byte-identical output. The existing failures prevent a literal green R19. |
| R20 | Required command lists, live-area documentation, and T1–T10 reports exist. |

The remaining preview requirements belong to T11 as planned.

## (a) Which rule passes in wording but fails in intent?

**The clearest case is the email boundary.**

`AGENTS.md:30–35`  
`docs/specs/017-new-sheet/spec.md:299–309`

R4 requires the build to fail on a leak. The implementation does that. The stronger boundary says the address must never appear in a served file. Finding 8 shows how a failed build can still be served.

The phone performance gate has a similar problem. It counts missed refreshes, but its calibration can redefine a slow run as normal.

**Observed.** I found no new runtime server, browser storage, prohibited runtime import, dependency, or automatic third-party request in the site code. The branch preserves the separate live build. The approved two-part email mechanism is consistent with R4.

## (b) From action to visible result

**Observed.** `playwright.site.config.ts:20–28` starts `npm run site:build && npm run site:preview`, supplies the fixture, and disables server reuse. The e2e tests therefore exercise the compiled site.

| Action | Visible result and worst-case path | Tested on `dist-site/`? |
|---|---|---|
| **Pan** | The paper, grid, and windows follow the pointer. A flick glides. Each moving frame updates the camera, 13 minimap rectangles, and the nearest project. Pinch also changes scale and grid spacing. | **Yes.** `camera.spec.ts:126–201,399–474,532–594`. Desktop layout budgets and touch pinch have checks. |
| **Window drag** | The window rises, gains a shadow, follows the grab point, and stops on release. At an edge, every frame moves both the camera and the window. | **Yes, with a gap.** `windows.spec.ts:68–264,320–437`. The hardest starting position is avoided. See finding 1. |
| **Phone tap on live area** | The cover disappears, the window fits the width, and Done appears. The next tap reaches the app. The hardest path combines sheet and app contacts or cancellation. | **Fixture only.** `touch.spec.ts:41–145,198–245`. The test injects live content before startup. The shipped page has stills, as approved. |
| **Expand and Restore** | Desktop grows and shrinks the window. Phone slides the full view over the small window. Focus enters the dialog and returns to Expand. The hardest path combines snapshot capture, layout, focus, iframe state, and interruption. | **Yes.** `expand.spec.ts:117–147,203–432,469–536`. The iframe is injected. The pixel check uses Chromium. See finding 4. |
| **Minimap drag** | The view follows the pointer under a fixed map scale. Release recalculates the map. A distant window can reduce a mark to 2 px. | **Yes.** `minimap.spec.ts:141–274`. Mouse drag, touch cancellation, distant travel, and keyboard navigation have checks. A completed touch drag lacks a dedicated assertion. |

**Derived.** The normal moving frame does bounded work for nine windows and six projects. The code contains no growing event history. The main performance risk remains the browser’s layout and painting work during Expand.

`site/src/main.ts:85–124` · `site/src/minimap.ts:47–74` · `site/src/panel.ts:58–79`

## (c) What each check protects

| Check | What the visitor experiences when it fails | What could go |
|---|---|---|
| **Go/no-go 2 — size** | A larger first download can delay the first usable sheet on a slow connection. | The speculative CSS import traversal can go if the build verifies that its output contains no unresolved CSS imports. Keep split-chunk coverage. |
| **Go/no-go 3 — speed** | The main content appears late, the page shifts unexpectedly, or the selected project responds late. | No visitor-facing metric is redundant. The upload limit has no known failing case for this GET-only page, although it belongs to the specified Fast 4G profile. |
| **Email scan** | The owner’s address becomes available to anyone who reads a served file. | None of the four required address forms can go. Each has a distinct failing unit fixture. |
| **`measure-phone.ts`** | The sheet or window hesitates, the transition jumps, or the requested action never happens. | The variable refresh denominator can go. Keep calibration as a diagnostic and retain action validation. |

**Observed.** The latest recorded Chromium run reports 10,965 bytes gzip, LCP 1,032 ms, CLS 0, and project latency 56 ms.

`docs/specs/017-new-sheet/build-T9b.md:115–118`

The earlier synthetic slow-click experiment justifies waiting beyond the first-input entry. That wait should stay.

`docs/specs/017-new-sheet/build-T9.md:90–94`

## (e) Unexplained branches, missing cases, and caught failures

### Code or tests without sufficient justification

- `tests/unit/site/checks.test.ts:48` treats an immediate dynamic import as lazy. This encodes the wrong expectation.
- `tests/site-e2e/panel.spec.ts:135–138` requires the camera to remain still after a long keyboard move. R17 gives a reason to remove that assertion when focus leaves the view.
- `scripts/measure-phone.ts:159–168` checks `gap <= 1.5 * interval` before rounding. The rounded count already excludes smaller gaps. The extra condition also changes the exact halfway case.

The pen cancellation test has a reason to stay. R13 explicitly covers lost pointer capture.

### Named edge cases without sufficient tests

| Case | Missing check |
|---|---|
| R1.a | A completed Vite build from a checkout path containing spaces. `build-T1.md:112–113` |
| R4.a | A completed build with a planted leak in the template. The recorded template attempt stopped before scanning. `build-T1.md:57,115` |
| R5.a | Request monitoring during minimap drag, keyboard navigation, Safari gesture events, and the remaining project controls. `requests.spec.ts:101–156` |
| R13 | An active app receiving a pinch, mixed app and sheet contacts, and lost capture during pan or pinch. `touch.spec.ts:125–145,198–245` |
| R14.e | Restore before the opening transition callback runs. The existing test waits for transition readiness and seeks to 50%. `expand.spec.ts:420–432` |
| R14.e | Tab and Shift + Tab through an active iframe. The iframe test checks state retention separately from the focus trap. `expand.spec.ts:321–398` |
| R16.a | Distant still request and decode timing. |
| R17.c | Contrast on the minimap and controls hidden at startup. |

### Caught failures

**Observed.** `site/src/expand.ts:63` discards every rejection from `transition.ready`. Intentional cancellation explains an expected rejection. Other transition failures receive the same treatment.

**Fix.** Distinguish an intentional skip from unexpected capture failure. Retain the instant fallback and make unexpected failures visible to the test runner.

The other catches have valid failure behavior.

- `site/src/main.ts:210–214` removes startup state and rethrows.
- `site/build-page.ts:61–66` rejects invalid links through validation.
- `scripts/measure-phone.ts:248–255` records failed actions and returns a failing exit code. Continuing through the remaining measurements preserves useful results.

## Disagreement with the lead’s review

I agree with the lead’s first two findings.

I disagree with the proposed implementation of finding 3. Enabling `build.manifest` without additional handling adds `.vite/manifest.json` to the output. That conflicts with R1.c and `tests/site-e2e/page.spec.ts:16–20`.

A manifest also cannot establish which dynamic imports execute before the first input. The actual request audit remains necessary.

`docs/review/spec-017-ponytail-review.md:37–44`

## Ready for the owner preview?

**No.** Fix finding 1 before the owner judges phone dragging. Fix finding 2 before accepting keyboard behavior. Fix findings 3 and 4 before using the S22+ results for Go/no-go 1.

Resolve the remaining Medium findings and record their dispositions before accepting the implementation. The lead’s existing rotation finding also remains open.

**Unverified.** I did not run a build, lint, Vitest, Playwright, or an actual device measurement. My reproductions used source modules with synthetic inputs. I relied on the lead’s reports for browser results and live-build equivalence. I did not access the private email file.

The planned T11 owner checks, real Safari, Samsung Internet, and 120 Hz remain outside this review.