# 018: Live demos in the new sheet (rebuild, part 2 of 4)

**Status:** Done 2026-12-14 (T1 to T7, branch `spec-018-demos`; the phone preview moved to spec 020 by the owner); approved 2026-12-14 (critiqued the same day: Codex, 15 findings, 12 accepted, 3 partly) · **Owner approval:** 2026-12-14, see the approval record ·
**Gates needed:** none for the build. G-push stays with the owner. 018 has no deploy.
**Related:** [spec 017](../017-new-sheet/spec.md) (the sheet, Done 2026-12-14, merged `f2acc10`);
[feature inventory](../../rebuild/feature-inventory.md) rows P5 to P12; [site/README.md](../../../site/README.md)
(live areas); specs 005 (Castle Wars, Pentimento), 006 (crawler, insider), 016 (InstaCAD); the R18 baseline
`docs/mockups/rargu-os-017/`; [OWNER_QUESTIONS](../../OWNER_QUESTIONS.md); critique
[`docs/review/spec-018-critique-codex.md`](../../review/spec-018-critique-codex.md).

## Why

The new sheet (017) shows a still picture in every project window. Today's rargu.dev shows five live demos there.
The new site must not go public with less than the live site has (spec 020 switches it). 018 brings the five demos
into `site/`, with the same look and behavior as today, and keeps the new sheet fast: a demo loads only when its
window comes near the view, and it runs only while you can see it.

## Claim labels

**observed** = I ran a command or read the file. **derived** = follows from observed facts. **inferred** = a guess,
with reasons. **Unverified** = not checked.

## Owner decisions this spec follows

| Decision | What 018 does |
|---|---|
| Split (2026-12-13) | 018 = live demos. CastleSiege and the three Quick tools apps stay stills until 019. |
| P6 (2026-12-14) | "Keep the sketch": Pentimento keeps today's scripted sketch. |
| Phone demos (2026-12-14) | "Tap the button directly": demos are not "tap to use" live areas. A tap on a demo button presses it. No cover, no Done. The cover stays for the apps (019). |
| Go/no-go 1 moved (2026-12-14) | The S22+ frame gate runs in 020, after 018 and 019, so it measures the sheet with the demos. |

## Assumptions

1. Today's demos are in `src/sheet/demos/` (1,867 lines with CSS and data, **observed** `wc -l`): Castle Wars
   (`castlewars.ts`, frames from `virtual:castlewars-frames`, a Vite plugin in `scripts/castlewars-frames.ts`),
   Pentimento (`pentimento.ts`), InstaCAD (`instacad.ts`, media in `public/sheet/instacad-*`, 720 KB), Crawler
   (`crawler.ts`, `crawler-data.ts`), Insider (`insider.ts`, `insider-data.ts`). They import `REDUCE`/`reduced`
   from `src/sheet/view.ts` and `ownPresses` from `src/sheet/demos/press.ts`. **observed**
2. Their markup comes from the old page generator, not from the demo modules: the Castle Wars canvas, unit names and
   controls, live footer fields, the Insider chart summary and caveats, the InstaCAD video and transcript
   (`scripts/sheet-content.ts:299-442`). The mounts query these elements. The new generator writes only a still and
   plain footer spans (`site/build-page.ts:197-207`). **observed** (Codex 7)
3. Today all five modules are imported at start (`src/sheet/main.ts:25-29`). Pentimento, Crawler and Insider mount
   at start; Castle Wars mounts when near or used; InstaCAD mounts at start and loads its poster when near
   (`main.ts:138,194-222`). Loading code per demo when near is **new** in 018. **observed** (Codex 15)
4. Pentimento has no `show` hook: it is mounted outside the visibility rule, and its timer schedules each line with
   no visibility check (`main.ts:138`, `pentimento.ts:106`). **observed** (Codex 4)
5. Some demos read layout while they run: Insider reads its canvas size and computed styles on each tick
   (`insider.ts:57,127`), Pentimento reads `clientWidth` and `scrollHeight` (`pentimento.ts:34,108`). **observed**
   (Codex 5)
6. The Castle Wars art is 6 PNG and 6 Aseprite JSON files, 95,012 bytes, in `src/apps/castlewars/art/`. The old
   plugin checks that the files exist but not that their contents parse (`scripts/castlewars-frames.ts:42-91`).
   **observed** (Codex 14, 15)
7. Spec 017 forbids imports from `src/` in `site/` (017 R2, lint rule) and Vite plugins (017 R1). Spec 020 deletes
   `src/`. So 018 copies the demo code, markup and assets into `site/`. **derived**
8. The new sheet treats a press on a `button` or `a` as a control: a touch tap presses it, a touch move over 15 px
   pans; a press on a button in the bar that moves drags the window (`site/src/gestures.ts:84-120`). With a mouse,
   a press in a window body (not the bar) does not pan (`gestures.ts:92`). So demos need no `ownPresses`.
   **observed** (Codex 10)
9. Today a failed lazy import retries with a fresh URL, and its stylesheet is reloaded separately
   (`src/sheet/main.ts:239-251`, `src/sheet/host/css-retry.ts`). A second `import()` of the same URL can reuse the
   failed fetch. **observed** (Codex 3)

## Terms

- **Near:** the window's box overlaps the view grown by half a view width left and right and half a view height
  above and below, computed from the window data and the camera (as `src/sheet/demos/visibility.ts:30-45`).
- **Seen:** the window's box overlaps the view, the tab is visible, and no other window is expanded. An expanded
  window is seen while the tab is visible. "Expanded" means its popover is open (`toggle` event), not the moment the
  Expand button is pressed.
- **Ready:** the demo has drawn its first usable frame: its controls exist and its images are decoded (Castle Wars:
  all six sheets loaded, or its error state).
- **Demo windows:** Castle Wars, Pentimento, InstaCAD, Crawler, Insider Trading.

## Requirements

| ID | Requirement | Label | Verify at | Gate |
|---|---|---|---|---|
| R1 | **Port.** The five demos run in the new site with today's look, markup, controls, texts, footers (P12), accessible names and descriptions, and behavior (P5 to P9), in both themes. Their code and CSS live in `site/src/demos/`, their markup in `site/build-page.ts`, copied from `src/sheet/demos/` and `scripts/sheet-content.ts` and changed only where the new sheet needs it (imports, presses, layout reads, the load and run rule, `[popover]` in place of `.expanded`). A visible difference from today needs the owner's OK at the preview. Nothing in `site/` imports from `src/`, and the new site still has no Vite plugin (017 R1, R2). | [Prop] | unit + e2e + preview | — |
| R2 | **Castle Wars frames without a plugin.** The frame data is a checked-in module in `site/src/demos/`, generated from the six Aseprite JSON files in `site/art/castlewars/` by a script. `site:build` regenerates it in memory and fails when it differs from the checked-in file. It fails with the file name when a JSON or PNG file is missing, does not parse, lacks a needed field or tag, or has a PNG size that does not match its frames. The six PNGs are in `site/public/castlewars/`. | [Prop] | unit | — |
| R3 | **Load when near (P11).** A demo's JS, CSS and assets load the first time its window is near, after the page's `load` event. A project press, a focus or a minimap move that brings the window near loads it the same way. Until the demo is ready, the still stays in a box of fixed size, with the demo's loading state (for example Castle Wars' "Loading…" and its controls), so nothing jumps and the footer is never clipped. A failed load keeps the still and shows a short error text with a Retry button (as Castle Wars does today, spec 005 R5); Retry fetches the failed chunk and its stylesheet again with fresh URLs and mounts once. With no JavaScript, the still stays (017 R16). | [Prop] | e2e | — |
| R4 | **Run only when seen (P10).** A demo animates, streams or plays only while its window is seen (Terms). When it stops being seen, it pauses within one frame and keeps its state (Pentimento: the current line and the time left before the next); when it is seen again, it goes on. The rule uses the window data and the camera (017 R7). While a demo runs, it reads no layout in script on a tick: sizes and colors are read once on mount, on a resize and on a theme change. | [Prop] | e2e | — |
| R5 | **Pointer and touch (owner, 2026-12-14).** Demo areas are not live areas: no `data-live`, no cover, no Done. Touch: a tap on a demo button presses it once; a contact on a demo button that moves more than 15 px pans the sheet and the button does not act; a contact on a button in the bar that moves drags the window (017 touch rules). Mouse: as today, a press and move from a demo button does not pan or drag, and the button does not act. A demo never calls `preventDefault()` on the sheet's pointer events. | [Prop] | e2e | — |
| R6 | **Expand.** An expanded demo window keeps the same demo elements and state (no reload, no restart; the same `video` and `canvas` nodes), and its demo is the only one that runs. A Restore during the opening View Transition leaves the demo in the right state for its place. After Restore, R4 applies again. The demo's controls and footer fit in an expanded window at 761 × 700 and 390 × 844. | [Prop] | e2e | — |
| R7 | **Reduced motion and theme.** Each demo keeps today's reduced-motion behavior, per demo: Castle Wars shows every unit at the first frame of the chosen animation (`castlewars.ts:46-49,196`); Pentimento shows the whole sketch at once; InstaCAD plays only on an explicit Run, and turning the setting on during playback pauses at the current time with Resume; Crawler shows its rows without streaming; Insider shows the end state of the chart. Pentimento's CSS animation has its own reduced-motion rule in `site/`. A change of the setting applies at once. Each demo has today's dark-theme colors, following the system setting. | [Prop] | e2e | — |
| R8 | **Requests and size.** Every JS and CSS file the page loads before the first input counts toward 017 Go/no-go 2 (27 KiB gzip), demo chunks for near windows included. A demo adds only same-origin requests: its JS and CSS chunks, the Castle Wars PNGs, the InstaCAD poster when near and its video only on Run. `dist-site/` gains these assets and nothing else (017 R1.c lists them). | [Prop] | unit + e2e | — |
| R9 | **Keyboard and screen readers.** Demo buttons keep today's names and states (`aria-pressed` and the like). When focus enters a window whose demo is not ready, the demo loads and focus stays in the window; once ready, its demo-area controls are in the Tab order after the window's links; Crawler's Pause and Insider's Replay keep today's place in the bar, before the links (E1). A focus on a demo control moves the camera to show it (017 R17), and the sheet's cached control boxes include the new controls. | [Prop] | e2e | — |
| R10 | **The live site does not change.** `npm run build` on the 018 branch writes the same `dist/` files, with the same contents, as on `main`. `npm test` and `npm run e2e` pass. | [Prop] | unit + e2e | — |
| R11 | **Docs.** `site/README.md` describes the demos (where they live, the load and run rule, how to add one, how to regenerate the Castle Wars frames). `docs/specs/README.md` has the 018 row. Each task has its build report. | [Prop] | review | — |

### Acceptance

The e2e tests run on a fresh `site:build`, served by `site:preview` on its own port (no reused server). The old
e2e tests of specs 005, 006 and 016 (`tests/e2e/castlewars.spec.ts`, `pentimento*`, `crawler*`, `insider.spec.ts`,
`instacad.spec.ts`) are the reference for behavior; each ported case says which old test it follows.

- **R1.a** Given the desktop start view in light and in dark, when each demo window is shown and its demo is ready,
  then a screenshot of the whole window matches today's site in the same state, and each difference is listed with
  its reason in the build report (`compare-vs-mock` against a local build of today's site) for the owner to accept
  or reject.
- **R1.b** Given each demo, when the visitor uses each of its controls, then it does what the old e2e test says.
- **R1.c** Given `site/`, when lint runs, then no file imports from `src/`, and `site/vite.config.ts` has no plugin.
- **R2.a** Given each of: a missing JSON, a missing PNG, a JSON that does not parse, a JSON with no `frames` or no
  needed tag, a PNG with the wrong size, a checked-in frame module that differs from the JSON, when `site:build`
  runs, then it stops and names the file.
- **R3.a** Given the desktop start view, when the page loads, then only the demos of near windows request their
  chunks, after the `load` event; a far demo requests nothing until its window is near.
- **R3.b** Given a far demo window and its chunk held back by the test, when the visitor presses its project in the
  panel, then the still and the loading state show, the window height and footer place do not change, the controls'
  boxes stay inside the window, and when the chunk is released the demo becomes ready.
- **R3.c** Given a demo whose JS chunk fails, and separately one whose stylesheet fails, when its window is near, then
  the still stays, the error text and Retry show, Retry makes new requests with fresh URLs, and the demo mounts once.
- **R4.a** Given a running demo, when the camera pans it out of the view, then it pauses within one frame of the first
  frame where it is out of view, and it resumes from the same state when it is back; when the tab is hidden, it
  pauses. Pentimento: a sketch paused mid-line resumes at that line.
- **R4.b** Given a 2 s pan during which a named visible demo ticks at least once, when the test counts layout reads in
  script (017 R7.a method), then there are none.
- **R5.a** Given a 390 × 844 touch page: a tap on a demo button acts once; a contact on a demo button that moves 40 px
  pans the sheet and the button does not act; a contact on a bar button that moves 40 px drags the window; a
  `pointercancel` leaves no button pressed. Given a mouse, a press on Insider's Replay that moves 40 px does not pan
  or drag, and Replay does not act (`tests/e2e/insider.spec.ts:691`).
- **R5.b** Given a touch page, when the test lists `[data-live]` in demo windows, then there are none.
- **R6.a** Given a running demo and a second near demo confirmed running, when the first is expanded, then the same
  `canvas` or `video` node continues, the second pauses; after Restore, the second resumes. Given a Restore during the
  opening transition, the demo's state matches its final place.
- **R7.a** Given reduced motion, when each demo is used, then it shows the per-demo result of R7; when the setting
  turns on during InstaCAD playback, then the video pauses at its current time and Resume continues from there.
- **R8.a** Given the e2e run, when the tests load the page and use every demo, then every request is same-origin and
  in R8's list, the InstaCAD video is requested only after Run, and the JS and CSS before the first input total at
  most 27 KiB gzip.
- **R9.a** Given the demo's chunk held back, when Tab moves focus into a demo window, then focus stays in the window;
  when the chunk is released, the next Tab reaches the demo's first control, Enter presses it, and the camera shows
  it.
- **R10.a** Given `main` and the 018 branch, when both run `npm run build` in clean worktrees, then the `dist/` file
  lists and SHA-256 hashes are the same.

## Approach

1. **Copy, then adapt.** Copy `src/sheet/demos/*` (without `visibility.ts` and `press.ts`) to `site/src/demos/`,
   and the demo markup of `scripts/sheet-content.ts` into `site/build-page.ts` (the still stays as the first child of
   the demo area). Replace the `../view` imports with a small reduced-motion helper. Remove `ownPresses`
   (assumption 8). Give each demo `mount`, `show(seen)`, `unmount`; add `show` to Pentimento. Move tick-time layout
   reads to mount, resize and theme change.
2. **Castle Wars frames.** Move the reading of `scripts/castlewars-frames.ts` into a function with full validation.
   A small script writes `site/src/demos/castlewars-frames.ts` (checked in); `site:build` compares. Copy the art.
   The old plugin stays for the live site until 020.
3. **Near and seen from data.** One function, as the minimap does: window boxes and the camera, checked in the frame
   loop only when the camera or a window moved, and on resize, `visibilitychange` and the popover `toggle`. No
   `IntersectionObserver` (Codex 6: a percent `rootMargin` uses the root width on all sides, and its timing under the
   transformed world is unverified).
4. **Mount.** After `load`, on the first "near", `import()` the demo module; on failure, Retry imports it with a
   `?retry=n` URL and reloads its stylesheet (assumption 9). Mount into the demo area under the still; remove the still
   when the demo is ready.
5. **Layer cost.** The world keeps one compositor layer (017 Approach 4). A running demo repaints its own area of that
   layer (**inferred**). The perf task records paint and raster time with demos running; only if that time is large,
   a running demo area gets its own layer.

Rejected: an `<iframe>` per demo (more requests and memory; demos need no gestures inside); sharing code with `src/`
(017 R2 forbids it, 020 deletes `src/`); a Vite plugin for the frames (017 R1); `IntersectionObserver` (step 3).

### Prior art

| Choice | Platform docs | Other prior art | This spec |
|---|---|---|---|
| Near and seen | MDN "Page Visibility API" (`visibilitychange`); MDN `popover` `toggle` event | Today's data rule (`src/sheet/demos/visibility.ts`); tldraw culls shapes from data; the 017 minimap | R4, R6 |
| Lazy code and retry | MDN `import()`; Vite "Dynamic Import" (one chunk per import) | Today's host retry with a fresh URL and CSS reload (`src/sheet/main.ts:239-251`) | R3 |
| Lazy media | MDN `<video>` `preload="none"`, `poster` | Spec 016 R5 (poster near, video on Run) | R8 |
| Layer per running demo | MDN `will-change` ("a last resort") | — | Approach 5 |

## Boundaries

- **Always:** copy, never import from `src/`. Keep today's demo texts from their source. Respect
  `prefers-reduced-motion`. Run `npm run lint`, `npm test`, `npm run site:e2e` and `npm run e2e` before a task is
  done.
- **Ask first:** a visible change to a demo beyond R1 (the owner sees it at the preview). A new package. A network
  request to another host (G-net). Any change under `src/` (the live site). Raising a budget.
- **Never:** deploy in 018. Use browser storage. Put the email address in a served file. Commit `art-source/`,
  `.claude/` or `tools/`.

## Out of scope

- CastleSiege, Paint, Music and Notes (spec 019). Their windows keep the stills.
- The switch-over, the S22+ Go/no-go 1 run, the resume page, redirects, Vite 8 (spec 020).
- New demo features, real crawler runs or market lookups (OWNER_QUESTIONS 2026-10-22, "later, separate work").

## Open questions

None. The two owner decisions are above. If the near demos at the start view push the pre-input JS and CSS over
27 KiB, the task stops and asks (Boundaries: raising a budget).

## Go/no-go

`Go/no-go:` on a fresh `site:build`:

1. **Size:** every JS and CSS file loaded before the first input, near demos included, totals at most 27 KiB gzip
   (017 Go/no-go 2; R8.a measures the responses).
2. **Speed:** 017 Go/no-go 3 still passes (`tests/site-e2e/speed.spec.ts`: LCP under 1.5 s, CLS 0, project press to
   paint under 100 ms), and the project press is also measured while the demo chunks are still loading.
3. **Moves with demos running:** headless Chromium, phone profile, CPU 4× slower: during a repeatable 2 s pan in
   which named visible demos tick, no main-thread task is over 50 ms (Long Tasks API) and no layout read in script
   (R4.b). Dropped frames (`scripts/measure.ts` `scoreTrace`) and paint and raster time are recorded in the build
   report as diagnostics, not as the gate (headless desktop raster is not the phone, 017 build-T11-phone-fix
   round 8).

The S22+ frame gate (017 Go/no-go 1) runs in spec 020 with the demos in place.

## Verification plan

| Level | Command or check | Covers |
|---|---|---|
| unit | `npm run lint`, `npm test` (frame validation cases), `npm run site:build` (frames compare, size) | R1.c, R2, R8 |
| e2e | `npm run site:e2e` and `npm run site:e2e:all` (Chromium, Firefox, WebKit) | R1.b, R3 to R9, Go/no-go 1 to 3 |
| live site | `npm run build` on `main` and the branch, file-by-file SHA-256; `npm run e2e` | R10 |
| preview | `compare-vs-mock` against a local build of today's site, each demo window; the owner tries the preview on the desktop and on a phone | R1.a, R5 (feel) |
| review | `ponytail-review` and a Codex implementation review | all |

## Approval record

2026-12-14 — the owner: "Approve spec 018". Scope: the whole spec, R1 to R11, as critiqued. Decisions: keep the
Pentimento sketch (P6); demo buttons tap directly on phones (no cover); a budget raise or a visible difference from
today's demos needs the owner's OK.

2026-12-14 — the owner, after the desktop preview and the list of four decisions with recommendations: "Looks good.
Push it". This accepts the preview and the four recommendations, and is the G-push for `spec-018-demos`:

- **E1 (R9):** Crawler's Pause and Insider's Replay keep today's place in the bar, before the project links.
- `windows.spec.ts:73` (017 R7.b) holds the demo chunks, so its limit of 5 layouts measures the sheet's drag alone.
- The phone preview (R5 feel) moves to spec 020, with the S22+ run, before the switch.
- Two rare differences from today are accepted: a failed InstaCAD poster shows Retry in place of Run, and Retry after
  a failed Castle Wars sprite starts again at Idle.
