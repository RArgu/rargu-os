# 017: The new sheet (rebuild, part 1 of 4)

**Status:** Done 2026-12-14 (T1 to T11, branch `spec-017-sheet`; Go/no-go 1 on the S22+ moved to spec 020 by the owner); approved 2026-12-13 (critiqued the same
day: Codex, 15 findings, 13 accepted or partly, 2 logged) · **Owner approval:** 2026-12-13, see the approval record ·
**Gates needed:** none for the build. G-push and G-deploy stay with the owner. 017 has no deploy.
**Related:** [feature inventory](../../rebuild/feature-inventory.md) (rows S, W, N, P, C, B),
[research findings](../../rebuild/research.md), [research plan](../../rebuild/research-plan.md);
[OWNER_QUESTIONS](../../OWNER_QUESTIONS.md) rows of 2026-12-13 (D1 to D7, the split); specs 001 (the first sheet),
013 (cut by D6), 014 (chip colors), 015 (panel), 016 (InstaCAD); mock v0.8 (the baseline until R18);
critique [`docs/review/spec-017-critique-codex.md`](../../review/spec-017-critique-codex.md).

## Why

The owner reported four problems with rargu.dev: Expand and Restore are slow and jump at the end, drags feel slow,
the fixed sheet feels small, and on phones the windows are hard to grab, the sheet is hard to pan and the minimap
can be missing. The research found one cause for most of them: the browser's layout engine does the camera's work
(derived, research.md § Summary 1). 017 builds a new sheet beside the live site. It has a camera in JavaScript, a
sheet with no edges, drag only, a minimap drawn from data, "tap to use" on phones, and an Expand that never moves
the window in the page. Demos and apps show a still picture until specs 018 and 019. rargu.dev does not change
until spec 020.

## Claim labels

**observed** = I ran a command or read the file. **derived** = follows from observed facts. **inferred** = a guess,
with reasons. **Unverified** = not checked.

## Owner decisions this spec follows

| Decision | What 017 does |
|---|---|
| D1 b (2026-12-13) | The sheet has no edges. The visitor can pan anywhere and drop a window anywhere. |
| D2 b (2026-12-13) | Drag only, as on a Windows desktop. No lean, throw or wobble. |
| D3 b (confirmed on the S22+, 2026-12-13) | Phones: "tap to use". One finger pans the sheet everywhere, also over windows. A tap makes a window's live area take touches. |
| D4 b (2026-12-13) | The four apps get their own pages in spec 019. In 017 their windows show a still picture. |
| D5 (2026-12-13) | Expand puts the window in the top layer. Desktop: the window grows to fill the screen, like Windows maximize. Phone: the full view slides up over the sheet. |
| D6 (no answer) | The inventory's suggestion applies: cut. No Demo/Try/Read tabs, no write-up pages, no `/p/` pages, no URL history. You can change this at approval. |
| D7 b (2026-12-13) | The accepted 017 build replaces mock v0.8 as the baseline (R18). |
| D8 (2026-12-14) | The owner: "I'm not a fan of the expand arrows and x, they seem... not clean/snappy." The bar icons (grip, home, Expand, Restore) are redrawn as one pixel-grid SVG set with a quick press state (task T9b). The new site has no close button. The owner accepted the new set on 2026-12-14: "New icons are better, keep them." |
| Split (2026-12-13) | 017 sheet, 018 live demos, 019 apps, 020 switch-over. The new site is built in its own folder. |

## Assumptions

1. The nine windows keep today's home places, sizes and bar text: CastleSiege, Castle Wars, Pentimento, InstaCAD,
   Crawler, Insider Trading, Paint, Music, Notes (`src/sheet/layout.ts:17-112`). The title block keeps its place at
   the bottom right of the old sheet area. **observed**
2. The project text is in `content/projects/*.md`, in the allowlist order of `scripts/sheet-content.ts:30-37`. No
   project sets `writeup: true`. **observed**
3. "Phone" means the site's phone query, `(max-width: 760px)` (`src/sheet/view.ts:12`). "Touch first" means
   `(pointer: coarse)`, as on the test page (`tools/spikes/sheet/index.html:139`). **observed**
4. Vite 6.4 is installed (`package.json`). The new site needs no Vite plugin, so it builds with Vite 6. The upgrade
   to Vite 8 and the Node 22.19 floor go to spec 020, when the old build plugins are deleted. **derived** (no 017
   feature needs Vite 8). If a 017 task needs Vite 8, that task stops and asks.
5. Support (research.md Q4): same-page View Transitions in Chrome 111+, Samsung Internet 23+, Safari 18+, Firefox
   144+. The popover attribute in Chrome 114+, Safari 17+, Firefox 125+. **Unverified** here (secondary sources).
6. The S22+ is set to 60 Hz (`dumpsys SurfaceFlinger`, 2026-12-13). 120 Hz is not measured. **observed**
7. Today's tuning values carry over: glide τ 0.18 s (`src/sheet/view.ts:10`), arrow key step 64 px
   (`view.ts:13`), edge scroll zone 56 px at 21 px/s per px of depth (`src/sheet/windows.ts:25-27`), panel width
   150 px on desktop (`src/sheet/sheet.css:636-645`; 280 px under 761 px, `:418`; corrected in T3), the view insets (`view.ts:86-112`: desktop, left to the panel's right edge +
   24 px and top 24 px; phone, top to the folded bar's bottom edge). **observed**
8. Four build helpers in `scripts/` import nothing from `src/`: `stack-colours.ts`, `site-identity.ts`,
   `email-parts.ts`, `check-no-email.ts`. `sheet-content.ts` imports old sheet code (`scripts/sheet-content.ts:7-25`),
   and `inks()` reads `src/sheet/sheet.css` by default (`scripts/stack-colours.ts:157`). **observed** (Codex #5)
9. The test page in `tools/spikes/` is a reference, not a source. `tools/` is not in git (spec 010). **observed**

## Terms

- **Free view:** the view minus the insets of assumption 7. "Fit", a project press and the start view place windows
  in the free view.
- **Live area:** an element with `data-live` in a window. In 017 no window has one. Specs 018 and 019 add them. The
  e2e tests add one with an `<iframe>` before the sheet starts (R13, R14).
- **Missed refreshes:** at 60 Hz, a frame interval of t ms counts as round(t / 16.7) − 1 missed refreshes.

## Requirements

| ID | Requirement | Label | Verify at | Gate |
|---|---|---|---|---|
| R1 | **Build beside the live site.** All new site code is in `site/`. `npm run site:dev`, `site:build` and `site:preview` use `site/vite.config.ts` with no Vite plugin. Its root, entry, public folder (`site/public/`) and output (`dist-site/`, emptied before each build) are set from the config file's own folder. A Node script writes `site/index.html` (git-ignored) from the content before Vite runs. Content changes need a restart of `site:dev`. `tsc --noEmit`, `npm run lint` and `npm run format` cover `site/`. No new package. | [Prop] | unit | — |
| R2 | **Imports.** Code in `site/` imports from `scripts/` only `stack-colours.ts`, `site-identity.ts`, `email-parts.ts` and `check-no-email.ts`, and nothing from `src/`. A lint rule enforces this. The new site has its own project loader and passes its own `--ink` colors to `chipColours`. | [Prop] | unit | — |
| R3 | **Page, HTML first.** One static page: the side panel, the nine windows and the title block. Each window is a named region with a heading, the bar text, year, status badge, summary, stack chips (014 colors), links, footer and a still picture (R16). Page title, description and Open Graph tags as today (`scripts/site-identity.ts`). The hidden name and "Drawn by" markup is gone (N8). The script turns on the sheet layout only after the sheet starts with no error. Else the windows stay in a readable column. | [Prop] | unit + e2e | — |
| R4 | **Email.** The Email link gets its address at runtime from two parts. The build reads the address from `content/private/email.json` or from the file named by `DPOS_EMAIL`. With no file, the page has no Email link and the build still works. With a file, the address is in no file of `dist-site/`, also not with `@` written as `&#64;`, `&#x40;` or `%40`, and `site:build` fails if it is. | [Prop] | unit + e2e | — |
| R5 | **Requests.** On load, the page requests only: the page, its JS and CSS, the font files and the stills. Using it (pan, zoom, drag, minimap, Expand, panel) adds only still requests. No request goes to another host. Links to other hosts work only when the visitor follows them. | [Prop] | e2e | — |
| R6 | **Camera, pan and zoom.** The camera is `{x, y, z}` in JavaScript, written as one `transform` on the world element once per frame. No edges. Zoom 10% to 160%. Pan: mouse drag on paper, one finger (R13), wheel and trackpad scroll, arrow keys (64 px), PageUp and PageDown (one view height). Zoom: Ctrl or ⌘ + wheel and pinch (two fingers, and Safari trackpad gesture events) at the pointer, + and − keys, and the −, +, fit buttons with a percent readout. "Fit" shows all windows in the free view. If that needs under 10%, Fit uses 10% and centers the box around the windows. A flick glides (τ 0.18 s). The viewport cannot scroll. The view size and the insets are measured on resize only (`ResizeObserver`, `visualViewport`). | [Prop] | unit + e2e | — |
| R7 | **No layout reads during a move.** Pan, pinch, zoom and drag read no layout. The minimap, the "is it in view" checks and the hit tests use the window data and the camera. | [Prop] | e2e | — |
| R8 | **Grid.** The blueprint grid fills the screen at every camera place and zoom, with no end. It moves and scales with the paper: sheet point (0, 0) is always on a major grid line. | [Prop] | e2e | — |
| R9 | **Drag (D2).** Drag a window by its title bar. The grab point stays under the pointer, also while the camera moves at a view edge (56 px zone). The held window has the larger shadow, with no transition. A press or a focus brings the window to the front by `z-index`, never by a DOM move. ⌂ and a double-click on the bar send it home at once. Alt + arrow keys move the focused window 24 px, and the Home key sends it home. No close button. On a touch-first screen the bar is 44 sheet px tall, and a touch on a bar that is under 24 CSS px tall on screen pans the sheet. | [Prop] | unit + e2e | — |
| R10 | **Minimap.** At the bottom right on desktop and on phones, inside the visible view after load, a rotation and a change of the browser bars. It shows every window at its current place (each mark at least 2 × 2 px) and the view box. It maps the box around the windows and the view, with a margin. The mapping stays fixed from a press on the map until the release or cancel. A click or a drag on it moves the view. Arrow keys on it move the view. It is drawn from data. | [Prop] | e2e + preview | — |
| R11 | **Panel and navigation.** The panel as today (N1 to N7): logo, the 2 × 2 links, the project list with status tags, the Quick tools icons, Reset page. A press on a project moves the camera to show its window in the free view. The project nearest the view center is marked. A Quick tools icon moves the camera to its window (start comes in 019). Reset page puts every window home at once and moves the camera to the start view. On a phone the panel folds into a bar with "about ▾". The Resume link goes to `/resume`, which works only after spec 020 (in the 017 preview it gives a 404 response). | [Prop] | e2e | — |
| R12 | **Start view (S13).** Desktop: 100% with CastleSiege's top left corner 24 px right of and 24 px below the free view's top left corner, as on today's site (owner, J1, 2026-12-14). If it does not fit at 100%, the zoom that fits it. Phone: CastleSiege fills the free view's width. | [Prop] | e2e | — |
| R13 | **Phone model, "tap to use" (D3 b).** On a touch-first screen, a live area is inactive: a cover is over it, and its `<iframe>` has `pointer-events: none`. A tap (under 15 px and 300 ms) on it makes the window active: the cover goes, the camera fits the window to the free view's width (at most 100%), and the area takes touches. A tap on the paper, Esc, or a Done button in the bar makes it inactive. Which surface owns a contact: see "Touch rules" below. | [Prop] | unit + e2e | — |
| R14 | **Expand and Restore (D5, W11).** ⤢ in the bar puts the window in the top layer (`popover`), and it fills the view. Its content stays the same elements (an iframe does not reload). Desktop (wider than 760 px): the window box grows from its place to the full view and shrinks back, with a same-page View Transition, and the moving box draws the window's shadow and background. Phone: the full view slides up from the bottom over the sheet and slides down on Restore, and the small window stays in its place. The expanded window is a modal dialog named by its title. Focus goes to ⤡ and stays in the window. On Restore it goes back to ⤢, and the camera does not move. Every other window, the panel, the minimap, the zoom buttons and the title block are `inert`, never an ancestor of the expanded window. ⤡, Esc and the Android Back gesture (a close request, where the browser sends one) call the same Restore. One `CloseWatcher` exists only while a window is expanded. A Restore during the opening animation ends restored, with nothing left `inert`. A browser without `showPopover` shows no ⤢. | [Prop] | e2e + preview | — |
| R15 | **Reduced motion and theme.** With `prefers-reduced-motion: reduce`, camera moves are instant, there is no glide, and Expand has no animation. A change of the setting stops a glide or an Expand animation at its end state at once. The dark theme follows the system setting. Each chip's text keeps a contrast of at least 4.5:1, measured on the new colors. | [Prop] | unit + e2e | — |
| R16 | **Still pictures.** Each window's demo area shows a still picture of today's demo at its home size, with alt text that says what it shows. `scripts/capture-stills.ts` makes them from a local build of today's site with Playwright, as JPEG files of at most 60 KB each in `site/public/stills/`. Each `img` has a real `src`, a `width`, a `height` and `loading="lazy"`, so it works with no JavaScript. Each still also has a dark version (`<id>-dark.jpg`, a `<picture>` source for `prefers-color-scheme: dark`), so the dark theme matches today's (added in the T3 review). | [Prop] | e2e | — |
| R17 | **Keyboard and screen readers.** Tab order: the panel, then the windows in project order, then the Quick tools windows (W12). A focus in a window moves the camera to show it in the free view (S14). The focus ring shows on every control, with a contrast of at least 3:1 in both themes. The only focus trap is an expanded window (R14). | [Prop] | e2e | — |
| R18 | **New baseline (D7 b).** After you accept the 017 preview, screenshots of the new site (1440 × 900 and 390 × 844, light and dark, the start view and one expanded window) go in `docs/mockups/` with the build's commit and their SHA-256 hashes. `docs/mockups/README.md` names them as the baseline for later specs. | [Prop] | preview | — |
| R19 | **The live site does not change.** On the 017 branch, `npm run build` writes the same `dist/` files, with the same contents, as on `main`. `npm test` and `npm run e2e` pass. | [Prop] | unit + e2e | — |
| R20 | **Docs.** `README.md` and `AGENTS.md` list the `site:*` commands. `site/README.md` describes the live area for specs 018 and 019. `docs/specs/README.md` has the 017 row. Each task has its build report. | [Prop] | review | — |

### Touch rules (R13)

1. A contact on the paper, on an inactive window or on a still: the sheet owns it. One finger pans. A second finger
   on the sheet turns the pan into a pinch at the two fingers' midpoint.
2. A contact on a bar (not a button): one finger drags the window. A second finger is ignored until the drag ends.
3. A contact in an active live area: the app owns it, also a pinch. The sheet gets no events from an iframe. To
   leave, the visitor taps the paper or Done, or presses Esc.
4. A press on a link or a button that moves more than the tap limit pans or drags. It does not follow the link or
   press the button.
5. During any pan, pinch or drag, every iframe has `pointer-events: none`. `pointerup`, `pointercancel` and
   `lostpointercapture` end the gesture and clear all of its state. The next contact starts a new gesture.

### Acceptance

The e2e tests run on a fresh `site:build`, served by `site:preview` on its own port (no reused server).

- **R1.a** Given a clean checkout, when I run `npm run site:build`, then it type-checks, writes the page, builds
  `dist-site/index.html`, and runs the email scan (R4) and the size check (Go/no-go 2), with exit code 0. The same
  from another working folder and from a checkout path with a space in it.
- **R1.b** Given a project file with a missing field (for example no `summary`), when I run `site:build`, then it
  stops with the file name and the field.
- **R1.c** Given `dist-site/`, when I list its files, then it has only the page, its assets, the font files and
  `stills/`. It has no `_redirects`, `_headers`, `404.html` or `sheet/`.
- **R2.a** Given a file in `site/` that imports from `src/` or from `scripts/sheet-content.ts`, when I run
  `npm run lint`, then lint fails.
- **R3.a** Given the built page with JavaScript off, when I scroll it, then every window's heading, summary, chips,
  links and still picture are on screen in reading order. The same when the sheet script throws at start (the test
  makes it throw).
- **R3.b** Given the built page, when I read the DOM, then there are nine windows in project order, each a region
  named by its heading, and the head has the title, the description and the Open Graph tags.
- **R4.a** Given the fake address (`DPOS_EMAIL=tests/fixtures/sheet-content/email.json`), when I add the address,
  or the address with `&#64;`, to the page template or to a file in `site/public/`, then `site:build` fails and
  names the file.
- **R4.b** Given the page built with the fake address, when I press the Email link, then its `href` is `mailto:`
  with the fake address.
- **R4.c** Given no email file, when I run `site:build`, then it passes and the page has no Email link.
- **R5.a** Given the e2e run, when the tests load the page and use each control and gesture, then every request is
  on the R5 list, and every request is to the page's own origin.
- **R6.a** Given the desktop view, when I drag on the paper by (dx, dy), then a window moves on screen by
  (dx, dy) ± 1 px. The same for wheel scroll and the arrow keys (64 px).
- **R6.b** Given a sheet point under the pointer, when I zoom with Ctrl + wheel, then that point stays under the
  pointer ± 1 px. The same for a two-finger pinch at its midpoint (phone profile).
- **R6.c** Given the start view, when I pan 20,000 px in each direction, then the camera goes there.
- **R6.d** Given any state, when I zoom far in or out by wheel, pinch, keys or buttons, then the zoom stays between
  10% and 160%.
- **R6.e** Given the windows at home, when I press "fit", then every window is fully in the free view. Given one
  window dragged 5,000 px away on a 360 × 640 phone, when I press "fit", then the zoom is 10% and the view center is
  the center of the box around the windows.
- **R6.f** Given a focus on any control in any window, when the focus moves, then the viewport's and the document's
  `scrollTop` and `scrollLeft` stay 0.
- **R7.a** Given the e2e test counts calls to `getBoundingClientRect`, `getClientRects` and the `offset*`,
  `client*` and `scroll*` getters, when it drags a window, pans, pinches and zooms, then the count during the moves
  is 0.
- **R7.b** Given Chromium (CDP `Performance.getMetrics`), when a test drags a window with 64 moves, then
  `LayoutCount` grows by at most 5. When it pans with 64 moves, it grows by at most 8. (The test page: 3 and 6,
  research.md Q1.) This is a performance budget, not proof of R7.
- **R8.a** Given cameras at (±50,000, ±30,000) and zoom 10%, 100% and 160%, when I read the grid layer, then grid
  lines are in every corner of the view, and sheet point (0, 0) is on a major line on screen ± 1 px.
- **R9.a** Given a window, when I drag its bar by (dx, dy) at zoom z, then the grab point stays under the pointer
  ± 1 px during the whole drag.
- **R9.b** Given a drag that ends with a fast pointer, when I release, then the window stops where it is (no
  throw), with no rotation.
- **R9.c** Given a held window that has moved at least 15 px (the tap limit, R13) since the press, with the pointer
  20 px into the right edge zone, when I hold it still for 1 s, then
  the camera moves right by 420 px ± 20%, and the grab point stays under the pointer ± 1 px.
- **R9.d** Given two windows that overlap, when I press the one behind, or Tab into it, then it is in front, and
  the DOM order of the windows is the same as before.
- **R9.e** Given a moved window, when I press ⌂, double-click its bar, or press Home in it, then it is at its home
  place in the next frame. Given a focused window, when I press Alt + →, then it moves 24 px right.
- **R9.f** Given the phone profile at the start view, when I measure each bar and each bar button, then each is at
  least 24 × 24 CSS px on screen (WCAG 2.5.8).
- **R9.g** Given a zoom where a bar is under 24 CSS px tall on screen, when a finger moves on the bar, then the
  sheet pans and the window does not move.
- **R10.a** Given 390 × 844, 360 × 640 and 1280 × 800, when the page loads, after a rotation to 844 × 390, and
  after the phone panel opens and closes, then the minimap box is fully inside the visible view and not under the
  panel bar.
- **R10.b** Given a window dragged 5,000 px away from the others, when the drag ends, then the minimap shows that
  window and the home windows, each mark at least 2 × 2 px, and the view box.
- **R10.c** Given the minimap, when I click a point on it, then the view center moves to the sheet point at that
  place. When I drag on it, the view follows, and the sheet point under the pointer at the press stays under it.
- **R10.d** Given a window far away, when I go there and back with the minimap by pointer and by arrow keys, then
  both ends are reached.
- **R10.e** Given the S22+ in Chrome, when the page loads and after a rotation, then the minimap shows (screenshots
  over `adb`).
- **R11.a** Given any camera, when I press a project in the list or a Quick tools icon, then its window is fully in
  the free view.
- **R11.b** Given a pan, when the view center is nearest to another window, then that project is marked
  (`aria-current`).
- **R11.c** Given moved windows and a moved camera, when I press Reset page, then every window is home and the camera
  is at the start view.
- **R11.d** Given the phone profile, when the page loads, then the panel is a bar with "about ▾", and a tap opens
  and closes it.
- **R12.a** Given 1280 × 800, when the page loads, then the zoom is 100% and CastleSiege is fully in the free view.
  Given 761 × 700, CastleSiege is fully in the free view at the zoom that fits it. Given 390 × 844, CastleSiege's
  width equals the free view's width minus the margins, ± 2 px.
- **R13.a** Given the phone profile and a live area with an `<iframe>`, when a finger moves 100 px from inside that
  live area, then the camera pans 100 px ± 2 px and the iframe gets no pointer event.
- **R13.b** Given the same window, when I tap the live area, then the cover is gone, the window fills the free
  view's width, and a second tap reaches the iframe.
- **R13.c** Given an active window, when I tap the paper, press Esc, or press Done, then the window is inactive again.
- **R13.d** Given an inactive window, when I tap a link or a bar button in it, then that link or button works on
  the first tap. When I press a link and move 30 px, then the sheet pans and the link is not followed.
- **R13.e** Given a pan, when a second finger touches the sheet, then the pan becomes a pinch. Given a drag, when a
  second finger touches, then the drag goes on and the zoom does not change.
- **R13.f** Given a pan, a pinch and a drag, when the test sends `pointercancel` in each, then the next one-finger
  move pans, and no iframe keeps `pointer-events: none`.
- **R13.g** Given a move of 16 px, or a press longer than 300 ms, when I release, then it is not a tap (unit test of
  the tap rule).
- **R14.a** Given 1280 × 800 and a window moved at zoom 62%, when I press ⤢, then the window fills the view and is
  in the top layer (`:popover-open`).
- **R14.b** Given the opening and the closing animation on desktop, when the test seeks the transition's animations
  to 1 ms before their end and takes a screenshot, then lets them end and takes a screenshot in the next frame, then
  the 5 px shadow strip along the window's right and bottom edges is the same in both, ± 2% of its pixels. At 50%
  progress, no grid pixel shows inside the window's box. This is the "second step" check.
- **R14.c** Given 390 × 844, when I press ⤢ and the test seeks the animations to 50%, then the full view is part way
  up from the bottom, the small window is at its place ± 1 px, and no animation changes the window's size. The
  same for Restore.
- **R14.d** Given a live area with an `<iframe>` that counts its loads and keeps a value that the test sets, when I
  Expand and Restore, then the load count is 1 and the value is kept.
- **R14.e** Given an expanded window, when I press Tab and Shift + Tab many times, then the focus stays in the
  window. When I press Esc, or ⤡, then the window is back in its place, the focus is on ⤢, the camera did not move,
  and nothing is `inert`. The same when Esc comes during the opening animation.
- **R14.f** Given 390 × 844 and 844 × 390, when a window is expanded, then ⤡ is fully inside the visible view.
- **R14.g** Given a browser with no View Transitions (the test removes `document.startViewTransition`), when I
  press ⤢, then the window fills the view with no animation. Given no `showPopover`, ⤢ is not in the bar.
- **R14.h** Given the S22+ in Chrome, when you press Back on an expanded window, then the window restores and the
  page stays. **Unverified** until the phone test.
- **R15.a** Given reduced motion, when I press a project, Reset page or ⤢, then the end state comes in the next
  frame. A flick has no glide.
- **R15.b** Given a glide or an Expand animation, when the test turns reduced motion on during it, then the end
  state comes in the next frame.
- **R15.c** Given the new site's `--ink` colors, when the build checks the chips, then each has a contrast of at
  least 4.5:1 in both themes, or the build fails.
- **R16.a** Given the desktop start view, when the page loads, then no still of a window more than 3,000 screen px
  from the view is requested. When I pan to that window, then its still is requested and decoded within 2 s.
- **R16.b** Given the built page, when I read each still's `img`, then it has `src`, `width`, `height`, `loading`
  and alt text, and the file is at most 60 KB.
- **R17.a** Given the page, when I press Tab from the start, then the focus goes through the panel, then the windows
  in project order, then the Quick tools windows. Each focused control is in the free view, not under the panel.
- **R17.b** Given each window, when the test reads the accessibility tree, then each window is a region named by its
  title.
- **R17.c** Given both themes, when the test measures the focus ring against the colors next to it, then the
  contrast is at least 3:1.
- **R18.a** Given your acceptance, when R18 is done, then the screenshots, the commit and the hashes are in
  `docs/mockups/` and its README.
- **R19.a** Given the 017 branch and `main` with the same content files, when I run `npm run build` on each, then the
  two `dist/` folders have the same file list and the same SHA-256 for each file, apart from the files that hold the
  CastleSiege open fix (B4, owner 2026-12-14).

## Approach

The smallest design that meets the requirements. The builder writes new code. It may read the test page and today's
code.

1. **Files (about):** `site/page.html` (the page with two slots), `site/build-page.ts` (the project loader with a
   small frontmatter parser, writes `site/index.html`), `site/vite.config.ts`, `site/checks.ts` (email scan, entry
   size, chip contrast), `site/src/main.ts`, `camera.ts`, `gestures.ts`, `windows.ts`, `minimap.ts`, `expand.ts`,
   `panel.ts`, `layout.ts` (the nine home places, copied from today), `email.ts` (copied, about 20 lines),
   `site.css`, `site/public/stills/`. Tests: `tests/unit/site/*.test.ts` (Vitest, so `npm test` runs them) and
   `tests/site-e2e/*.spec.ts` with `playwright.site.config.ts`. Phone measurement: `scripts/measure-phone.ts`
   (Go/no-go 1).
2. **Fonts:** the CSS points at today's files in `public/fonts/` with a relative `url()`, so Vite copies them with a
   hash. No second copy in git.
3. **No JavaScript:** the page lays the windows out in a column. The script adds a class to `<html>` after the sheet
   starts, and that class turns on the sheet layout.
4. **Camera:** a pure module for the math (screen to sheet, zoom at a point, fit, glide), unit-tested. One frame
   loop writes the world `transform`, the grid's `background-position` and `background-size`, and the moved
   windows' `translate`. The viewport has `overflow: clip` and `touch-action: none`. `html` and `body` have
   `overscroll-behavior: none`. The world keeps `will-change: transform` (one layer, built once). When a zoom
   settles with no finger down and no glide, the layer is rebuilt once so text is sharp at the new zoom (research
   Q2; owner decision 2026-12-14, Go/no-go 1).
5. **Gestures:** Pointer Events with `setPointerCapture`, by the touch rules. The tap rule is a pure function.
6. **Expand:** `popover="manual"` and `showPopover()` in `document.startViewTransition()`. Desktop: one name
   (`win`), with the shadow and the background on `::view-transition-group(win)`. Phone: two names (`win-small`,
   `win-big`), so the browser does not morph them. `CloseWatcher` where the browser has one, else a keydown
   listener for Esc.
7. **Builder:** the Codex model `gpt-6.3-astra` (owner, 2026-12-13), in write mode, one task at a time, on branch
   `spec-017-sheet`. Claude reviews each diff and runs the checks. Codex (the default critic) does the implementation
   review.

Rejected: a scroll-based pan (it is the cause, research Q1); a canvas-drawn sheet (the text must work with no
JavaScript and with screen readers); upgrading to Vite 8 in 017 (it would change the live build too, assumption 4);
storing window places between visits (no browser storage, inventory A8); reusing `loadProjects` (it imports old
sheet code that 020 deletes, assumption 8); the root `public/` folder for the new site (it would put files in the
live `dist/` and old routes in `dist-site/`, Codex #4).

### Prior art

Read 2026-12-13 for the research report (`tools/research/reports/Fast canvas portfolio rebuild.md`), unless a date
is given.

| Choice | Platform docs | Other prior art | This spec |
|---|---|---|---|
| Camera as numbers, one `transform`, no native scroll | MDN `transform`, `will-change` (it keeps a layer and can keep text blurry) | tldraw and xyflow source: one transform on one element, `touch-action: none`, screen-space grid, minimap from data | R6, R7, R8, R10 |
| Drag with pointer capture | W3C Pointer Events 3, MDN `setPointerCapture` | tldraw, xyflow | R9, R13 |
| Tap limits | — | Leaflet `tapTolerance` 15 px, tldraw 16 px, Excalidraw 300 ms | R13 |
| "Tap to use" | Google Maps JavaScript API `gestureHandling: "cooperative"` | Leaflet GestureHandling plugin | R13 |
| Target size | WCAG 2.2 SC 2.5.8 (24 px, AA), Android 48 dp | — | R9 |
| Expand in the top layer | HTML popover attribute (MDN); same-document View Transitions (MDN, developer.chrome.com) | Windows maximize (owner, D5); Material bottom sheet (phones) | R14 |
| Modal focus and `inert` | WAI-ARIA APG modal dialog pattern; HTML `inert` (an inert ancestor makes its subtree inert, also in the top layer) | — | R14 |
| Esc and Android Back | HTML standard: close requests and `CloseWatcher` (Chrome 126+) | — | R14 |
| Lazy stills | HTML `loading="lazy"` (MDN) | — | R16 |
| No-JavaScript layout | MDN progressive enhancement | — | R3 |
| Build with no plugins | Vite docs: `root`, `publicDir`, `build.outDir` | — | R1 |

## Boundaries

- **Always:** the `AGENTS.md` rules (lint, test and e2e before "done"; a static site; reduced motion; claim
  labels). Change only `site/`, `tests/unit/site/`, `tests/site-e2e/`, `playwright.site.config.ts`,
  `scripts/capture-stills.ts`, `scripts/measure-phone.ts`, `scripts/measure.ts` (its helpers, so unit tests need no
  Playwright), and the lines for `site:*` in `package.json`,
  `.gitignore`, `tsconfig.json`, `.eslintrc.cjs`, the format globs, `README.md`, `AGENTS.md` and the docs of this
  spec. Added 2026-12-14 (owner, R19): the six tests that fail on `main` on Windows
  (`tests/unit/check-no-email.test.ts`, `tests/unit/demo-contrast.test.ts`,
  `tests/unit/castlesiege/ai/alphabeta.test.ts`, `tests/e2e/castlesiege-sheet-perf.spec.ts:494`,
  `tests/e2e/compact-sheet.spec.ts:572` and `:650`) and the path handling in `scripts/` that they test. `dist/`
  stays byte-identical (R19.a); a fix that needs `src/` stops and asks. The one exception, also 2026-12-14 (owner, B4:
  "Fix the live code now"): opening a long saved CastleSiege game in `src/apps/castlesiege/` and its unit tests, so no
  main-thread task is over 200 ms (`tests/e2e/castlesiege-sheet-perf.spec.ts:494`).
- **Ask first:** any new package; any change to the live site's code (R19); `git push`; using the phone (you connect
  it); a task that needs Vite 8.
- **Never:** deploy in 017. Put the email address in a served file. Use browser storage. Import from `tools/` or
  `src/`. Commit `art-source/`, `.claude/` or `tools/`.

## Out of scope

- Live demos (spec 018). Apps, their pages and the Start button (spec 019). In 017 the Quick tools icons only move
  the camera.
- The resume page, the 404 page, the redirects, the headers, the deploy, deleting the old code, Vite 8 and the Node
  floor (spec 020).
- Font conversion from TTF to WOFF2 (inventory B9). The new site uses today's font files.
- D6 features (tabs, write-ups, `/p/` pages, URL history) and the Try tab (C9).
- Measuring at 120 Hz, unless you set the phone to Adaptive.

## Open questions

No question blocks this spec. You can change these defaults at approval:

1. **D6:** no answer, so the suggestion (cut) applies.
2. **Vite 8:** in spec 020, not 017 (assumption 4).
3. **Android Back** restores an expanded window (R14). I suggest it because a phone visitor expects Back to close a
   full view. It uses no history entry.
4. **Home places:** today's places (assumption 1). The inventory suggested new places (W1). With no edges, I see no
   reason to move them now.
5. **Reset page:** windows go home at once (D2), and only the camera moves. Today they fly home (N6).
6. **Missing minimap:** closed 2026-12-14. The owner: "I must have been wrong. Testing on phone, both mobile and
   desktop mode, I see the minimap." No new test; R10.a and R10.e stay the coverage.

## Go/no-go

`Go/no-go:` on the 017 preview build:

1. **S22+ in Chrome, 60 Hz** (`scripts/measure-phone.ts`, phone over USB, 3 runs of each action): a window drag, an
   edge drag, a pan on paper, a pan that starts on a still, and a pinch have 0 missed refreshes. Expand and Restore
   have at most 2 missed refreshes, all within 100 ms of the press, and 0 after that. The script fails a run when an
   action does not happen, and it reads no geometry during a timed action. A missed refresh is a frame that Chrome
   reports as dropped (`PipelineReporter`, affects smoothness), with touch moves sent at 60 Hz (owner, 2026-12-14,
   Sol's order). **Moved (owner, 2026-12-14):** the phone was not available after round 8, so this check is a gate
   of spec 020: it must pass on the S22+ before the switch-over. 017 closes with it Unverified.
2. **Size:** all JavaScript and CSS that the page loads before the first input, split chunks included: at most
   27 KiB gzip (`site/checks.ts` in `site:build`, and the e2e list of loaded files).
3. **Headless Chromium, phone profile, CPU 4× slower, Fast 4G, no cache, a fresh `site:build`:** LCP under 1.5 s,
   CLS 0, and the latency from a project press to the next paint under 100 ms (Event Timing)
   (`tests/site-e2e/speed.spec.ts`).

## Verification plan

| Level | Command or check | Covers |
|---|---|---|
| unit | `npm run lint`, `npm test` (Vitest: `tests/unit/site/`: camera math, tap rule, page build, email scan) and `npm run site:build` (type check, page, email scan, size, chip contrast) | R1, R2, R3, R4, R6, R9, R13.g, R15.c, Go/no-go 2 |
| e2e | `npm run site:e2e` (Playwright, Chromium, on a fresh `site:build`: desktop 1280 × 800 and 761 × 700, phone 390 × 844 and 360 × 640 with touch) | R3 to R17, Go/no-go 3 |
| e2e | `npm run site:e2e:all` (adds Firefox and WebKit, desktop) | R6, R9, R10, R14.g, R17 |
| e2e | `npm run build` on `main` and on the branch, then compare `dist/`; `npm test` and `npm run e2e` (the live site) | R19 |
| preview | `npm run site:build && npm run site:preview`. You try it on the desktop and on the S22+. I run `scripts/measure-phone.ts` over USB and take the minimap screenshots. I record your judgment of Expand and Restore on both. | R10.e, R13, R14 (feel, R14.h), R18, Go/no-go 1 |

Not covered: Safari on a real Mac or iPhone, Samsung Internet (its terms screen is not accepted), and 120 Hz. Each
stays **Unverified** in the build reports.

## Approval record

2026-12-13 — the owner: "Approve spec 017". Scope: the whole spec, R1 to R20, as critiqued. The defaults in "Open
questions" stand: D6 cut; Vite 8 in spec 020; Android Back restores an expanded window; today's home places; Reset
page puts windows home at once. The builder is the Codex model `gpt-6.3-astra` (Approach 7). Approving the spec
approves no gate: G-push and G-deploy stay with the owner, and 017 has no deploy.

2026-12-14 (T11, owner decisions): (1) Codex round 2: "Fix all": R2-1 to R2-5, R2-7 and Codex 13 in one builder
round, the lead verifies, no third Codex round; spec text for R2-6 (R9.c) and R2-8 (Boundaries). (2) J1: "Today's
place" (R12). (3) R19: "Fix in 017": the six old failing tests (Boundaries). (4) Open question 6: closed, the minimap
shows on the S22+.

2026-12-14 (T11, B4): the owner: "Fix the live code now". The CastleSiege open path in `src/` may change (Boundaries,
R19.a), with no limit loosened.

2026-12-14 (T11, Go/no-go 1): Sol's diagnosis (`docs/review/spec-017-gonogo1-sol.md`) and the phone variants
(`build-T11-measure.md`): building the layer at the press dropped frames. The owner: "I want a simple solution …
I'm open to caching if it won't get out of hand", then "Yes, do it" to a permanent world layer, verified on desktop
until the phone is available again (Approach 4).

2026-12-14 (T11, Go/no-go 1): the owner: "Gate before 020 switch". The S22+ run of Go/no-go 1 moves to spec 020
(before the switch-over); 017 closes without it.

2026-12-14 (T11): the owner: "Accept" (the 017 preview). R18 done: the screenshots in `docs/mockups/rargu-os-017/`
are the new baseline (`docs/mockups/README.md`).
