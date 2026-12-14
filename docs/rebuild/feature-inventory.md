# Rebuild: feature inventory

**Status:** In owner review. Created 2026-12-13. The owner answered D1 to D5 and D7 on 2026-12-13 (also in
`docs/OWNER_QUESTIONS.md`). **Open:** D6, and the rows below the key decisions.
**Next:** the research ([research-plan.md](research-plan.md)), then the rebuild spec.

## How to use this file

1. Read "Your four problems" and "Key decisions" first. The key decisions set the shape of the rebuild.
2. Each table row is one feature of the live site: what it does now, where the code is, and my suggestion.
3. Write your answer in the **Owner** column: Keep, Change, Cut, or a note. You can also reply in chat with the
   IDs, for example "Cut P6 and C10. Keep the rest."
4. A row with no answer means "use the suggestion".

Suggestions:

- **Keep:** rebuild it with the same behavior.
- **Change:** keep the purpose, but build it a different way (the note says how).
- **Cut:** do not rebuild it.
- **Ask:** I need your answer. For some rows the research gives data first.

## What I checked

- Observed: I read the code in `src/sheet/`, `src/apps/`, `scripts/` and `content/` at commit `ecfd4e5`.
- Observed: the live site https://rargu.dev in the built-in browser (Chromium), 2026-12-13, at desktop size and in
  375 × 812 phone emulation.
- Not done: frame timing. The browser pane was hidden, so timings from it are not reliable. The research measures
  them on real devices ([research-plan.md](research-plan.md), Q1).

## Your four problems: the likely causes

Download size is not the problem. The first view loads about 187 KiB (compressed, fonts and sprites included). The
entry script is 18.7 KiB, and the page has 661 elements (observed: `performance` resource entries on the live
site). The causes are in the code that runs during pan, zoom, drag and expand. A new framework alone will not fix
them. The rebuild must change how those interactions work.

| # | Problem | Likely cause | Label |
|---|---|---|---|
| 1 | Expand and Restore jump in the last step | Expand moves the window into a full-page layer first, so its content lays out again at full size (`src/sheet/expand.ts:136`, `src/sheet/readme.css:205`). The animation then scales it with a different x and y scale, so text and canvas stretch (`expand.ts:110`). At the end the browser draws the window again at full resolution. Restore is worse: at the end it moves the node back into the scaled sheet, and the content lays out again at the small size (`expand.ts:165`). That last redraw is the jump. | Derived from the code. Not measured. |
| 2 | Drag feels slower than expected | (a) The held window leans with a damped spring, so the tilt follows the pointer late (`src/sheet/windows.ts:211`, spec 010 R1). (b) Each pointer move draws the window, asks for a minimap redraw, and runs the demo visibility check. That check reads `getBoundingClientRect()` just after the transform write, which forces a style update in the same move (`windows.ts:107-108`, `src/sheet/demos/visibility.ts:81`). (c) Apps and demos keep running in the window while it moves. | Inferred from the code. Not measured. |
| 3 | The sheet feels cramped | The sheet is a fixed 3000 × 1640 px rectangle (`src/sheet/layout.ts:3`). A thrown window always lands inside it (`windows.ts:245`), and the scroll range stops at its edge. | Observed in the code. |
| 4 | Phone: hard to grab a window, hard to pan, no minimap | (a) A window moves only by its title bar (`windows.ts:254`). At the phone start zoom (55 %) the bar is 18 px high (observed). Common touch guidance is 44 to 48 px. (b) A touch on a running app belongs to the app (`src/sheet/main.ts:309`). The apps start by themselves when they come near the view (`main.ts:391`). So most of the screen does not pan, and you must find bare paper. (c) In Chromium phone emulation the minimap shows at the bottom right, 140 × 106 px (observed). On your phone it does not show. | (a), (b): observed and derived. (c): cause **Unverified**. I need your phone model and browser. |

## Key decisions (answer these first)

| ID | Decision | Today | Options | Suggestion | Owner |
|---|---|---|---|---|---|
| D1 | Sheet size | Fixed 3000 × 1640 px | a. Fixed. b. No edges: the visitor can pan and put windows anywhere. | **b** (your request) | **b** (2026-12-13) |
| D2 | Window motion | Drag, lean while held, throw with a flight, then a pin wobble | a. All of it. b. Drag only (the grab point stays under the pointer). c. Drag and a short throw, no lean, no wobble. | **Ask.** I suggest b or c. Spike 1 shows what the throw costs. | **b** (2026-12-13): minimal, as on a Windows desktop. No lean, throw or wobble |
| D3 | Phone model | The same canvas as desktop at 55 % | a. The same canvas, with large drag handles and one-finger pan almost everywhere. b. "Tap to use": a window is a still picture until you tap it. One finger pans anywhere. The tapped window takes touches, and a large handle drags it. c. No canvas on phones: a vertical list of the same windows, and a tap opens one full screen. | **Ask.** I suggest b. Spike 3 tests a and b on your phone. | **b** (2026-12-13), to confirm with Spike 3 on your phone |
| D4 | Live apps in windows (CastleSiege, Paint, Music, Notes) | An app host runs them in the page: 2,498 lines in `src/sheet/host/`, 10,880 lines of app code (CastleSiege 4,316), 2,218 lines in `src/ui/` | a. Port the host as it is. b. Each app is its own page (for example `/apps/paint/`), shown in its window by an `<iframe>` that loads on first use. c. Cut the Quick tools (Paint, Music, Notes) and keep CastleSiege. | **Ask.** I suggest b for CastleSiege. Paint, Music and Notes: your choice of b or c. | **b** for all four apps (2026-12-13): each app has its own page |
| D5 | Expand (full page view of a window) | An in-page layer with a FLIP animation | a. Same page, with the browser's View Transitions. b. Each project has a real page at `/p/<id>/`, and Expand goes there with a cross-page view transition. c. No animation. | **Ask** after Spike 2. | Decide after Spike 2 (2026-12-13) |
| D6 | Demo · Try · Read tabs, write-up pages, URL history | Built in spec 013. No project has a write-up and no Try tool exists, so visitors never see them (observed: no `writeup: true` in `content/projects/*.md`, and `registerTool` has no caller outside tests). | a. Rebuild the tabs. b. Cut the tabs. Add a plain write-up page when a write-up exists. | **b** | |
| D7 | Layout baseline | Mock v0.8 and the `compare-vs-mock` step | a. Keep v0.8. b. A new small mock, or the accepted spike, becomes the baseline. | **b** | **b** (2026-12-13) |

## S. The sheet

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| S1 | Mouse drag on bare paper pans the sheet | `view.ts` | Keep | |
| S2 | One finger pans the sheet, but not on title bars, controls or running apps | `view.ts:23`, `main.ts:309` | Change (D3) | |
| S3 | Plain wheel and trackpad scroll pan the sheet | `view.ts` | Keep | |
| S4 | Glide after a flick (speed decays, τ = 0.18 s) | `view.ts` | Keep | |
| S5 | Zoom by Ctrl or ⌘ + wheel, trackpad pinch (Safari gesture events) and two-finger pinch | `view.ts` | Keep | |
| S6 | Zoom buttons −, +, fit and the percent readout | `index.html`, `view.ts` | Keep | |
| S7 | Zoom range: "fit the whole sheet" up to 160 % | `view.ts` | Change: with no edges (D1), "fit" means "fit all windows" | |
| S8 | Arrow keys pan the sheet 64 px | `view.ts` | Keep | |
| S9 | Minimap at the bottom right: click, drag and arrow keys move the view. It shows the windows and the view box | `view.ts` | Change: it must show on phones, and with no edges it maps the area around the windows | |
| S10 | Cream paper with a blueprint grid | `sheet.css` | Keep: draw it so it repeats with no end | |
| S11 | Title block at the bottom right ("Drawing RArgu OS, Sheet 1 of 1") | `index.html` | Keep | |
| S12 | Insets, so that no window stays under the side panel | `view.ts` | Change: simpler with no edges | |
| S13 | Start view: 100 % with CastleSiege beside the panel. Phone: CastleSiege fills the width (55 % at 375 px) | `view.ts` | Change: the phone start view follows D3 | |
| S14 | A keyboard focus in the sheet pans it into view | `view.ts` | Keep (accessibility) | |
| S15 | One gesture at a time: pan, drag, minimap or a press in an app | `gestures.ts` | Change: fewer rules, from D3 | |
| S16 | Dark theme from the system setting | `sheet.css` | Keep | |
| S17 | Reduced motion: every motion goes to its end at once | all | Keep (`AGENTS.md` rule) | |

## W. Windows

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| W1 | Nine windows at fixed home places | `layout.ts` | Keep, with new places | |
| W2 | Drag by the title bar. The grab point stays under the pointer | `windows.ts` | Keep. Handle size follows D3 | |
| W3 | Lean while held (spring, up to ±12°) | `windows.ts`, `physics.ts` | Cut (D2) | Cut (D2) |
| W4 | Throw: the window flies on after release (τ = 0.12 s, 360 px maximum) | `windows.ts`, `physics.ts` | Ask (D2) | Cut (D2) |
| W5 | Wobble after the window lands | `physics.ts` | Cut (D2) | Cut (D2) |
| W6 | Larger shadow while held | `sheet.css` | Keep, with no transition | |
| W7 | The sheet scrolls when a held window is near the view edge | `windows.ts` | Keep | |
| W8 | A press or a focus brings a window to the front | `main.ts` | Keep | |
| W9 | Home button (⌂) and a double-click on the bar send a window home | `windows.ts` | Keep | |
| W10 | Alt + arrow keys move the focused window 24 px. The Home key sends it home | `windows.ts` | Keep (keyboard access) | |
| W11 | Expand and Restore buttons (⤢, ⤡), with the focus kept in the window and Esc to restore | `expand.ts` | Change (D5) | |
| W12 | Windows are Tab stops in project order | `main.ts` | Keep | |
| W13 | No close button (owner, 2026-10-24) | none | Keep, unless you want one | |

## N. Side panel

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| N1 | Logo "RArgu OS" | `scripts/sheet-content.ts` | Keep | |
| N2 | Links: Resume, GitHub, LinkedIn, Email (2 × 2) | `sheet-content.ts` | Keep | |
| N3 | Project list: a press pans to the window. The project nearest the center is marked | `main.ts`, `view.ts` | Keep | |
| N4 | Status tags in the list (play, wip, demo) | `sheet-content.ts` | Keep | |
| N5 | Quick tools icons (Paint, Music, Notes): pan to the tool and start it | `main.ts` | Keep (D4) | |
| N6 | Reset page: every window flies home, then the start view | `main.ts` | Keep | |
| N7 | Phone: the panel folds into a bar with "about ▾" | `main.ts`, `sheet.css` | Change (D3) | |
| N8 | Hidden name, title, tagline and "Drawn by" block (spec 015: hidden, not deleted) | `sheet-content.ts`, `index.html` | Cut the hidden markup. Keep the text in the page title and metadata | |

## P. Project windows and demos

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| P1 | Header: title, year, status badge, summary (20 words or fewer) | `sheet-content.ts` | Keep | |
| P2 | Stack chips in GitHub Linguist and brand colors | `content/stack-colours.json`, `scripts/stack-colours.ts` | Keep | |
| P3 | Project links (repo, live site) | `content/projects/*.md` | Keep | |
| P4 | CastleSiege: the real game against the bot, in the window | `src/apps/castlesiege/` | Keep. D4 decides how | |
| P5 | Castle Wars: animated sprite viewer, 6 units, animation buttons, pause | `demos/castlewars.ts` | Keep | |
| P6 | Pentimento: a scripted sketch that runs on a press (the project is in planning) | `demos/pentimento.ts` | Ask | |
| P7 | InstaCAD: a recorded video that plays on "Run the agent" only | `demos/instacad.ts` | Keep | |
| P8 | Focused Crawler: simulated four-column crawl, with pause | `demos/crawler.ts` | Keep | |
| P9 | Insider Trading: simulated chart with a spike and flagged wallets, with replay | `demos/insider.ts` | Keep | |
| P10 | A demo animates only while it is in the view and the tab is visible | `demos/visibility.ts` | Keep (important for speed), without layout reads during a drag | |
| P11 | Demos and apps load only when they come near the view or are used | `main.ts` | Keep | |
| P12 | Window footers ("6 units · 19–21 frames each", "dot size = trade size") | `sheet-content.ts` | Keep | |

## A. Hosted apps

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| A1 | App host: `OS` object, in-memory file system, menus, dialogs, keyboard shortcuts, scoped CSS, "Try again" after a failed load | `src/sheet/host/`, `src/ui/` | Change (D4) | |
| A2 | CastleSiege menus. Game: New, Open, Save, Undo, Flip board. Options: bot level, bot style, opponent, hot-seat, music. Help: About, Play online | `src/apps/castlesiege/main.ts` | Keep | |
| A3 | CastleSiege music (Tracker songs) | `castlesiege/music.ts`, `system/usr/share/music/` | Ask | |
| A4 | Paint: pencil, eraser, fill, line, rectangle, ellipse, picker, select, undo, zoom, pixel grid, save .png | `src/apps/paint/` | Ask (D4) | Keep, own page (D4) |
| A5 | Music (Tracker): patterns, instruments, loop, demo song, WAV export (90 s maximum) | `src/apps/tracker/` | Ask (D4) | Keep, own page (D4) |
| A6 | Notes (Writer): text editing, find and replace, word wrap, font size, save .txt, yellow window | `src/apps/writer/` | Ask (D4) | Keep, own page (D4) |
| A7 | App themes (default, night) | `system/etc/themes/` | Keep, if apps stay | |
| A8 | Files stay in memory. A download saves them. No browser storage | `host/memfs.ts` | Keep (rule) | |

## C. Content, pages and links

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| C1 | Project text from `content/projects/*.md`, in a fixed list and order | `sheet-content.ts` | Keep | |
| C2 | Resume page `/resume` from `content/resume.md` | `scripts/build-resume-html.ts` | Keep | |
| C3 | 404 page | `public/404.html` | Keep | |
| C4 | Redirects for old addresses (`/next`, `/about`, `/work`, `/projects`, `/contact`, `/writing`, `/terminal`) | `public/_redirects` | Keep | |
| C5 | The Email link gets its address at runtime from two parts. The address is never in the served files, and a leak fails the build | `email.ts`, `scripts/check-no-email.ts` | Keep | |
| C6 | Page title, description and Open Graph tags | `scripts/site-identity.ts` | Keep | |
| C7 | With no JavaScript, the project text and links still show. Demos say that they need JavaScript | `sheet-content.ts` | Keep (HTML first) | |
| C8 | Write-up pages `/p/<id>/`, the Read tab, case-studies JSON, URL history | `expand.ts`, `tabs.ts`, `read.ts`, `history.ts`, `scripts/p-pages.ts` (1,254 lines with CSS and scripts) | Cut (D6) | |
| C9 | Try tab for live tools (specs 011 and 012: approved, not built) | `tool-events.ts` | Cut now. Plan it again later | |
| C10 | Content files that the site does not read: `content/work/`, `education/`, `writing/`, `contact.md`, `easter-eggs.md`, `images/`, `projects/whole-plant-ice-cream.md` (DevPageOS files) | none (observed by `grep` in `scripts/` and `src/`) | Ask: cut them, or use them on an About or resume page | |

## B. Build, deploy and checks

| ID | Feature now | Code | Suggestion | Owner |
|---|---|---|---|---|
| B1 | Vite and TypeScript, Node 22.18 or newer | `vite.config.ts` | Change: the least tooling that works (research Q7) | |
| B2 | Build plugins: page content, app chunks, scoped app CSS, app files, Castle Wars frames, `/p/` pages, routes (3,574 lines in `scripts/`) | `scripts/` | Change: keep only what the new build needs (research Q7) | |
| B3 | Build guard: no third-party URL and no old-OS code in the bundle | `scripts/sheet-guard.ts` | Change: keep only the third-party URL check | |
| B4 | Size budget: 150 KiB gzip of JS and CSS | `sheet-guard.ts:81` | Keep, with a new number from the research | |
| B5 | Icon generator (1,217 lines) | `scripts/gen-icons.ts` | Keep if the apps stay. Else Cut | Keep (D4: the apps stay) |
| B6 | Deploy to the Cloudflare Worker `rargu-devpage` (static files). `deploy:live` checks the live site and rolls back on a failure | `wrangler.jsonc`, `scripts/deploy-live.ts` | Keep | |
| B7 | Cloudflare Web Analytics beacon (owner, spec 010 R9) | Cloudflare edge | Keep | |
| B8 | Tests: 57 e2e files and 61 unit test files (34,368 lines) | `tests/` | Change: a smaller set for the new features. Keep the CastleSiege engine and bot tests | |
| B9 | Self-hosted fonts: Pixel Operator (4 TTF files) and Instrument Sans (2 woff2 files) | `public/fonts/` | Keep. Convert the TTF files to woff2 | |
