# Rebuild: research findings

**Status:** Draft, 2026-12-13. Phone measurements done in Chrome. D3 (b, "tap to use") and D5 (phones: sheet;
desktop: the window grows like Windows maximize) are decided. Open: the minimap cause, Samsung Internet, Safari and
Firefox.
**Input:** [research-plan.md](research-plan.md), [feature-inventory.md](feature-inventory.md).
**Sources:** the research report `tools/research/reports/Fast canvas portfolio rebuild.md` and its notes (local
only), and the test pages in `tools/spikes/` (local only, spec 010).

## Summary

1. **One cause for the four problems (derived).** Today the browser's layout engine does the camera's work. The
   sheet scrolls to pan, the code measures the page during moves, and Expand moves the window to another place in
   the page. Fast canvas apps (tldraw, xyflow) keep the camera as three numbers in JavaScript and give the browser
   only transforms. The rebuild does the same.
2. **The test page confirms it (observed, headless Chromium and Chrome on your S22+).** On the phone, a drag drops
   no frames (the live site drops one in each run). Headless, a drag does about a quarter of the style work and a
   fifth of the script work. The late Restore frame (the "jump") is gone. A one-finger pan that starts on an app
   moves the sheet. The app in the iframe does not reload on Expand or Restore.
3. **Expand (D5):** on a phone, the full view slides up over the sheet, and Restore slides it back down. The
   small window stays in its place, so there is no morph between two layouts. On a desktop, the window itself
   grows to fill the screen and shrinks back, like Windows maximize. Never move the window in the page.
   Page-to-page transitions are out: Samsung Internet does not support them, and they restart the apps.
4. **Phone:** "tap to use" (D3 b) is the "cooperative" mode of embedded maps, applied to one window. It works only
   if `pointer-events: none` is on each inactive `<iframe>` itself.
5. **Minimap on your phone:** it shows in Chrome on your phone today (observed). Samsung Internet had never been
   opened on the phone. So the cause is still open, and I need to know where and when you saw it missing.
6. **Tooling:** Vite 8 with no plugins, plus one Node script that turns the Markdown into HTML with `marked`. No
   new package. Most of today's 3,574 lines of build scripts can go.
7. **Still open:** the minimap cause, speed at 120 Hz (your phone is set to 60 Hz), Samsung
   Internet, Safari and Firefox.

## Q1: the live site and the test page, measured

**How (observed):** `node tools/spikes/measure/measure.mjs <url> <label> [--phone]`, headless Chromium 1248 with
Playwright, 2026-12-13.

- Desktop profile: 1440×900, CPU not slowed.
- Phone profile: 412×915, pixel ratio 2.625, touch input, CPU slowed 4×.
- Each value is a count for the whole gesture: style recalculations / layouts / script time in ms / the longest
  frame in ms. A drag is 64 moves on desktop and 48 on the phone profile.
- Headless Chromium draws at about 300 frames per second, so the usual frame times mean little. The counts, the
  longest frame and the Long Animation Frames entries are the useful values. Real phone numbers need the S22+.

| Run | Live site (rargu.dev) | Test page (`tools/spikes/sheet/`) |
|---|---|---|
| Desktop: drag a window | 253 / 11 / 48 / 10.1 | 67 / 3 / 11 / 13.4 |
| Desktop: pan | 12 / 11 / 17 / 33.4 | 71 / 6 / 12 / 3.5 |
| Desktop: Expand | 84 / 2 / 9 / 16.6 | 88 / 85 / 11 / 10.0 |
| Desktop: Restore | 82 / 2 / 7 / 13.3 | 88 / 87 / 12 / 6.7 |
| Phone: drag a window | 226 / 1 / 190 / 16.7 | 50 / 1 / 35 / 3.5 |
| Phone: pan on paper | 7 / 6 / 57 / 10.0 | 49 / 3 / 46 / 6.7 |
| Phone: pan that starts on a running app | The sheet does not move | The sheet moves (153 px) |
| Phone: Expand | 85 / 8 / 40 / **83.4** | 64 / 62 / 33 / 30.1 |
| Phone: Restore | 96 / 16 / 38 / **46.6** | 66 / 64 / 32 / 20.0 |

What this shows:

1. **Drag (observed):** the test page does about a quarter of the style work and a fifth of the script work. The
   live site recalculates style about 4 times for each move. The test page does it about once.
2. **Expand on the phone profile (observed):** the live site has one 83 ms frame at the start. The Long Animation
   Frames entry is 78 ms: the Expand click handler (38 ms) and a CastleSiege resize callback (26 ms). The test
   page's longest frame is 30 ms, at the start, when the browser takes the "before" picture.
3. **Restore on the phone profile (observed):** the live site's animation ends at the right place. Then one 47 ms
   frame comes about 50 ms after the motion stops. That frame is the window moving back into the sheet (layout and
   paint again). This is the "jump" you see. The test page never moves the window out of the sheet, and has no
   late frame.
4. **The app keeps running (observed in the browser pane):** the test app in the iframe shows the time it loaded.
   The time is the same before Expand, after Expand and after Restore. So the iframe does not reload.
5. **Pan (observed):** the test page recalculates style once in each frame, because it writes the camera transform.
   The live site scrolls natively, which needs no style work but does layout. Both are cheap here. The live site
   had one 33 ms frame during the pan; the test page had none over 7 ms.
6. **Expand layouts (observed, derived):** the test page does about one layout in each frame of Expand and
   Restore (85 on desktop). The cause is the default View Transition animation, which changes the width and height
   of the transition layer in each frame. The total layout time is small (6 ms desktop, 19 ms phone profile). The
   rebuild can animate a scale instead if the phone shows a cost.
7. **Phone touch (observed):** with model a (no cover), a one-finger pan that starts on a running app does not
   move the sheet (`?model=a`: 0 px). With model b (tap to use), it does.

### Expand methods on the phone profile

Longest frame in ms for each run (observed, 2026-12-13, `?expand=vt|pop|none`). In every test page run, the longest
frame is in the first 50 ms, when the browser takes the "before" picture. No run has a late frame.

| Method | Expand | Restore |
|---|---|---|
| Live site (moves the window, non-uniform scale) | 83 | 47, about 50 ms after the motion stops |
| Camera method + View Transition (`vt`) | 30, 40, 46 | 20, 27, 37 |
| Top layer (`popover`) + View Transition (`pop`) | 50, 47, 40 | 44, 27, 30 |
| No animation (`none`) | 20, 13 | 13, 16 |

- The two animated methods overlap, so the headless numbers cannot choose between them (derived).
- An animated Expand costs one frame of 30 to 50 ms at the start, with the CPU slowed 4×. The draft budget is
  33 ms. The S22+ decides if this frame is visible (see "Phone test").

Test page bugs found and fixed during the measurement (observed):

- The windows were not placed at their start positions on load.
- **A focus inside the sheet scrolled the sheet.** The Expand button kept focus, and the browser scrolled the
  `overflow: hidden` viewport by 262 px to show it. Fix: `overflow: clip`, which cannot scroll. The rebuild must use
  `overflow: clip` on the viewport for the same reason.

## Findings for Q2 to Q9

The research report has the sources for each point. Labels are as in the report.

| Q | Finding | Label |
|---|---|---|
| Q2 pan and zoom | tldraw and xyflow write one `transform` on one world element in each frame, set `touch-action: none` on the canvas, draw the grid in screen space, and draw the minimap from data. None of them uses native scroll. | Observed in their source |
| Q2 sharp text | Chrome draws the content again at each new zoom, unless the element has `will-change: transform`. Then the content stays blurry until the property goes. tldraw and xyflow do not set it on the camera layer. The test page sets it only while the camera moves (`?wc=0` turns it off, for the phone test). | Sources; test page observed |
| Q3 drag | Chrome sends `pointermove` just before the frame callback, so one write per frame adds no delay. Coalesced events, predicted events and `pointerrawupdate` do not help a window drag. A 120 Hz frame has 8.3 ms. | Sources; derived |
| Q4 Expand | The jump comes from moving the window in the page and from the non-uniform scale. A normal move also reloads an iframe. `moveBefore()` keeps the iframe, but Safari does not have it. | Sources; observed on the live site (Q1) |
| Q4 support | Same-page View Transitions: Chrome 111+, Samsung Internet 23+, Safari 18+, Firefox 144+. Page-to-page transitions: not in Samsung Internet through version 31. | Sources (caniuse, web-features) |
| Q5 phone | Maps solved the same conflict with "cooperative" mode. The browser reads `touch-action` once, when the touch starts. A tap is a release within about 15 px and 300 ms (Leaflet 15 px, tldraw 16 px, Excalidraw 300 ms). The test page now uses 15 px. | Sources |
| Q5 handle | WCAG asks for 24 px (AA) or 44 px (AAA), Android for 48 dp. At the phone start zoom of 55%, a 44 px handle in sheet units is only 24 px on screen. Size the handle in screen pixels (scale it by 1/zoom). | Sources; derived |
| Q5 minimap | The minimap is plain HTML, a direct child of `<body>` (`index.html:28`), so a script error or a transformed parent cannot hide it. Likely causes, most likely first: Samsung's bottom address bar, a page that is wider than the screen or zoomed, dark mode, an ad blocker. | Observed in the code; causes inferred |
| Q6 iframes | A same-origin iframe shares the page's main thread. Chrome does not slow hidden same-origin iframes. So the page must send "pause" to each app, and heavy app work stays in Workers. Create the iframe on a tap (not `loading="lazy"`). Unload it by removing it, never by changing `src` (that adds a Back step). Bring a window to the front with `z-index`, never by moving it. Use no `sandbox` attribute. | Sources; inferred |
| Q7 tooling | Vite 8.4.2 with no plugins needs 13 packages. Eleventy needs 128 and Astro 176. A site with no build step loses hashed file names (so every file is checked again on each visit), minification and Worker bundles. TypeScript 7 dropped many JSDoc patterns, so a "JavaScript with JSDoc" rewrite is not worth it. Spike 4 was not built: the package counts and the sources settle it. | Observed by `npm view`; sources |
| Q8 speed | The download is already small. Cloudflare already sends zstd or Brotli and `immutable` for hashed files. Keep the draft budgets. Test also with Chrome's "mid-tier mobile" CPU setting, because the S22+ is faster than a typical 2026 phone. | Observed with `curl`; sources |
| Q9 keyboard | Windows in reading order (rows, then left to right). The camera moves to show the focused window. Arrow keys pan, PageUp and PageDown move one screen, + and − zoom. Arrow keys on a focused handle move the window. Each iframe has a `title`. Under reduced motion, camera moves are instant and Expand has no animation or a short crossfade. | Sources (tldraw, Excalidraw, WCAG); inferred |

## Recommended way to build (input for spec 017)

1. **Page:** one static `index.html`. The build writes the project text into it from the Markdown files. Each
   window is a `<section>` with a heading, in reading order. The text and links work with no JavaScript.
2. **Camera:** `{x, y, z}` in JavaScript. One `transform` on the world element, written once per frame. A grid
   layer the size of the screen. The minimap and the "is it visible" checks use the window data, never
   `getBoundingClientRect()`. A `ResizeObserver` gives the view size. The viewport has `overflow: clip`, and
   `html` and `body` have `overscroll-behavior: none`.
3. **Drag:** by the handle only, with `setPointerCapture`. Store the pointer on each move and write one
   `translate()` per frame. No throw, lean or wobble (D2). During any drag, pan or pinch, one class on the root
   sets `pointer-events: none` on all iframes.
4. **Phone (D3 b, to confirm):** an inactive window has `pointer-events: none` on its iframe and a "Tap to use"
   cover. A tap (under 15 px, under 300 ms) makes it active. A tap on the paper, Esc or a Done button makes it
   inactive. One finger pans everywhere else, two fingers pinch.
5. **Expand (D5, owner 2026-12-13):** never move the window in the page. Test page: `?expand=auto` (the default).
   - The window becomes a `popover` (top layer) and fills the screen. Its iframe does not reload (observed).
   - Phone or desktop: the site's phone query, `(max-width: 760px)` (`src/sheet/view.ts:12`), read at each Expand.
   - **Desktop: the window grows, like Windows maximize.** A same-page View Transition morphs the window box from
     its place to the full screen. The moving box draws the window's shadow (the shadow fix) and has a solid
     background. On a desktop the reflow is less visible: the window gets bigger in both directions, and the text
     size does not change at 100% zoom (inferred; not yet tried by you).
   - **Phone: the sheet:**
     a same-page View Transition gives the small window and the full view different names (`win-small`,
     `win-big`), so the browser does not morph one into the other. The full view slides up from the bottom; the
     small window stays still in its place. Restore slides the full view down and shows the small window in its
     place under it (test page `?expand=sheet`).
     A plain CSS slide with no View Transition would save the first frame, but the window's place on the sheet
     would be empty while the full view slides down (derived). So keep the View Transition.
   - The browser's popover styles must be overridden. WebKit has an open bug with top-layer close transitions
     (**Unverified** in Safari).
   - Reduced motion: no slide, the full view shows at once.
6. **Apps (D4):** each app is its own page at `/apps/<name>/`. Its window shows a picture and a Start button. A tap
   creates the iframe. The page and the app talk through a short message list: `pause`, `resume`, `save`, `ready`,
   `focusin`, `escape`. Start with one live app and one paused app on phones, and measure.
7. **Build:** Vite 8 with no plugins, `tsc --noEmit` for type checks, and one Node `.ts` script with `marked` for
   the Markdown. Raise the Node floor to 22.19 (wrangler and Lighthouse need it). Upgrading Vite from 6 to 8 is a
   dependency change, so the spec names it for your approval.
8. **Not carried over:** the scroll sizer, the window motion physics, the in-page app host, and most of the build
   plugins. Port an old part only when a missing feature proves the need.

## Budgets (draft)

- Pan, pinch and drag: no dropped frames on the S22+ at its refresh rate (120 Hz: 8.3 ms per frame).
- Expand and Restore: at most one dropped frame, at the start, and none during or after the slide. The sheet on
  the S22+ (Chrome, 60 Hz, 3 runs): one 33 ms frame at the start of each Expand and Restore, in one run two.
- LCP under 1.5 s on Fast 4G, INP under 100 ms, CLS 0.
- Entry JavaScript and CSS: about 27 KiB compressed at most.
- Each budget must also hold with Chrome's "mid-tier mobile" CPU setting.

## Phone test (your S22+)

**Phone (observed with `adb`, 2026-12-13):** Galaxy S22+ (SM-S906U1), Android 16, Chrome 159.0.8154.58, Samsung
Internet 31.0.0.81. Samsung Internet 31 is built on Chromium 148 (its user agent). In Chrome the page is 411 × 759
CSS px, pixel ratio 2.625. The peak refresh rate is set to 60 Hz (`dumpsys SurfaceFlinger`). So every phone number
here is at 60 Hz: 16.7 ms is one frame, and 33 ms means one dropped frame.

**How (observed):** `adb reverse tcp:5180 tcp:5180` makes the test server reachable on the phone.
`node tools/spikes/measure/measure.mjs <url> <label> --cdp=http://127.0.0.1:9222` runs the same measurement in the
phone's Chrome over USB (`adb forward`), with no emulation and no CPU slow-down. DevTools sends the touches, not a
finger. Three runs of each.

| Run | Live site (rargu.dev) | Test page |
|---|---|---|
| Drag a window | One dropped frame in each run | No dropped frames |
| Pan on paper | No dropped frames | No dropped frames |
| Pan that starts on a running app | The sheet does not move | The sheet moves (150 px) |
| Expand | A 50 ms frame and a 34 ms frame at the start. One long task of 70 to 73 ms: the Expand click handler (25 to 33 ms) and a CastleSiege resize callback (11 to 16 ms). | Animated (`vt` or `pop`): one 33 to 51 ms frame at the start, none later. No animation: no dropped frames. |
| Restore | One or two 33 to 50 ms frames about 350 ms after the tap, at the end of the motion. A 50 to 59 ms task with no script in it (layout and paint). **This is the jump.** | Animated: one 33 to 50 ms frame at the start, none later. No animation: no dropped frames. |

What this shows:

1. The phone confirms the headless results (observed).
2. The jump at the end of Restore is real on the phone, and the test page removes it (observed).
3. An animated Expand drops one or two frames at the start, with both methods. The motion after that drops none
   (observed). The cause is likely the moment when the browser takes the "before" picture (inferred from the
   timing). The two methods are the same within the spread of the runs.
4. **Minimap (observed):** in Chrome on the phone, rargu.dev shows the minimap at the bottom right (screenshot over
   `adb`; box at 255, 637, 140 × 107 px, inside the 411 × 759 page). The test box in `diag.html` is also inside the
   page in Chrome and in Samsung Internet. So none of the researched causes shows today.
5. **Samsung Internet:** it opened its first-run screen, which asks you to accept its terms. I did not accept them.
   The page behind it loaded, so the values above come from it.

**Your test (2026-12-13):** model b feels better than a (D3 b confirmed). The top layer (`pop`) feels better than
the camera method. Both showed a "second step" just before the end of Expand and Restore.

**The "second step" (observed, phone screen recording, `node tools/spikes/measure/vt-video.mjs`):**

1. During the animation, the browser shows two pictures of the window, clipped to the window's box. The window's
   5 px shadow is outside that box, so the shadow was missing for the whole animation. It came back at once in the
   first frame after the motion (about 41,000 screen pixels changed in one frame). It was also cut off at once at the
   start of Expand.
2. Fix in the test page: the moving box draws the shadow itself, and it has a solid background, so the sheet does
   not show through while the two pictures fade (`?vtfix=0` shows the old CSS). After the fix, Expand ends with no
   change after the motion.
3. What remains at the end of Restore (about 25,500 pixels): the edges move by about one screen pixel and the text
   gets sharper. The picture of the window was taken at full size and shrunk to the sheet zoom; the real window is
   drawn directly at that zoom. This happens only when the sheet zoom is not 100% (inferred from the cause).

**Owner: the morph feels unnatural on the phone (2026-12-13).** On the phone, the small window is a 620 px wide
layout shown at 62% (387 px on screen). The full view is a 411 px wide layout at 100%. These are two different
layouts, and a View Transition can only resize the box and fade between a picture of each. So the window hardly gets
wider on screen (387 to 411 px), gets about twice as tall (394 to 759 px), and its text grows and wraps again
(derived from the measured sizes). Two common phone patterns are now on the test page (observed working in phone
screen recordings):

- `?expand=sheet`: no morph. The full view slides up over the sheet and back down, and the small window stays in
  its place. This is the usual phone pattern (inferred).
- `?expand=grow`: the Material "container transform". Both pictures fit the box width, and the old one fades out
  before the new one fades in, so two layouts never show at once
  ([MaterialContainerTransform](https://developer.android.com/reference/com/google/android/material/transition/MaterialContainerTransform)).

**Hands-on steps (2026-12-13: done in Chrome, except 6 and 7):**

1. Pan with one finger anywhere, also when the finger starts on a window.
2. Tap inside the CastleSiege window to use it, and draw. Tap the paper to leave it.
3. Drag a window by its title bar. Pinch to zoom.
4. Expand (the ⤢ button) and Restore. Try the three links in the top-left box: the default, `pop` and `no anim`.
   Which feels best? Do you see a delay at the start?
5. Tap `a` (no "tap to use") and compare with `b`.
6. Tell me where and when the minimap was missing for you (browser, page state, and what you did before).
7. Optional: Settings > Display > Motion smoothness > Adaptive. Then I can measure at 120 Hz.

## Risks and gaps

- **120 Hz is not measured.** Your phone is set to 60 Hz. At 120 Hz a frame has 8.3 ms, half the time. Whether
  Samsung Internet draws at 120 Hz is **Unverified**.
- **DevTools touches are not finger touches.** A real finger can feel different (for example the tap limits). Your
  hands-on test covers this.
- **Safari is not tested.** Safari has bugs with blurry text in scaled content and in iframes under a scaled
  parent. Desktop Safari needs a Mac. iOS Safari needs a Mac for its inspector.
- **Firefox is not tested** on the test page.
- **Live iframe cost on a phone** (memory, start time) has no published number. Spike 5 measures it with the real
  CastleSiege.
- **Canvas sharpness inside an app:** `devicePixelRatio` inside the iframe does not include the sheet zoom
  (**Unverified**). The app may need a `scale` message.
- The test page is for measurement only. The rebuild does not copy its code (research-plan.md, Method).

## Next

1. Try `?expand=auto` on the desktop (the window grow) and confirm it feels like Windows.
2. Then spec 017 (spec, Codex critique, your approval, tasks). The Codex model `gpt-6.3-astra` does the rebuild work.
