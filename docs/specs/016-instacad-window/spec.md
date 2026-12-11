# 016: InstaCAD window (work sample with a recorded demo)

**Status:** Verified (local) 2026-12-11 (branch `spec-016-instacad`); approved 2026-12-11; critiqued (10 findings, 9 accepted, 1 partly); implementation review 8 findings, all fixed · **Owner approval:** 2026-12-11, see the approval record · **Gates needed:** none
for the build (G-deploy and G-push stay with the owner)
**Related:** 001 (layout table, R12 card list, R19 Tab order, R22 budget), 005 (Pentimento: the closest format, R3
loading rule, R4 visibility, R6 Run button, R7 reduced motion), 013 (tabs: this window gets none), 014 (stack chip
colours), 015 (R6 two-line copy, R2 panel size); mock v0.8 (`docs/mockups/README.md`); critique
[`docs/review/spec-016-critique-codex.md`](../../review/spec-016-critique-codex.md).

## Why

The owner wants his new project, InstaCAD, on the sheet as a work sample in the same format as the other project
windows: project text, stack chips, a link, and a small live demo. InstaCAD is an AI-native mini-CAD (an agent writes
build123d models through an MCP server; the owner sees and edits them in a Three.js viewer on localhost). Nothing of
it can run in a static site, so the demo is a short real recording of the viewer.

## Claim labels

**observed** = I ran a command or read the file. **derived** = follows from observed facts. **inferred** = a guess,
with reasons. **Unverified** = not checked.

## Assumptions

1. The sheet is 3000 × 1640 sheet px (`src/sheet/layout.ts:3`). Free space at top right: Pentimento ends at x 2320
   (1720 + 600), Music starts at y 700 (x 2400 to 2956). The title block sits at the bottom right (`right: 40px`,
   `bottom: 40px`, `src/sheet/sheet.css:159`). **observed**
2. A window at x 2400, y 80, w 560 ends at x 2960, 40 px from the sheet edge (as the title block), and has 80 px to
   Pentimento (the same gap as Castle Wars to Pentimento). With h ≤ 600 it ends above Music (y 700). The sheet does not
   grow. **derived**
3. The recording is `InstaCAD/docs/media/demo.mp4` (InstaCAD commit `aa57cb3`): 1280 × 720, H.264, 25 fps, 16.8 s, no
   audio, 329,572 bytes, `moov` before `mdat` (fast start). It shows a reenacted agent chat on the left and the real
   InstaCAD viewer on the right; the frame itself says "reenacted session · real viewer". **observed** (`ffprobe`,
   atom scan, frames at 0, 4, 8, 12, 16.5 s)
4. Playwright 1.63's Chromium (headless shell, revision 1248 on this machine) plays the H.264 MP4: `canPlayType`
   gives "probably" and `currentTime` advances. **observed** 2026-12-11 (the first draft guessed the opposite; Codex
   #9). The MP4 (the original) is the first source; a WebM (VP9) copy is the fallback for browsers without H.264.
5. The sheet's first load must not load demo assets (001 R22). The Castle Wars sprites load when the window becomes
   eligible (005 R3). **observed** (`src/sheet/main.ts:190-200`)
6. On Windows the build does not start on `main`: `hasSheetPage` compares a backslash path with `/index.html`
   (`scripts/sheet-guard.ts:27`), so `npm run build` and `npm test` fail at once. Two other path checks use
   `relative()`, which gives backslashes on Windows: the guard's module rules (`sheet-guard.ts:116`), the app CSS
   scope (`scripts/host-css.ts:141,159`) and the no-test-modules check (`vite.config.ts:51`, Codex #6). **observed** 2026-12-11 (`npm run build` and `npx vitest run` on `main`,
   Windows 11, Node 24.15). The owner works on Windows now, so verification needs these fixed.

## Requirements

| ID | Requirement | Label | Verify at | Gate |
|---|---|---|---|---|
| R1 | Content: `content/projects/instacad.md` with the same frontmatter fields as the other windows (`title`, `short`, `year`, `stack`, `links`, `status`, `summary`) and a first-person body (What it is, Why I'm building it, What was hard, Install), about as long as `pentimento.md`. Only facts the owner gave (2026-12-11 brief). | [Prop] | unit | — |
| R2 | Chips: `stack: [Python, build123d, MCP, Three.js, JavaScript]`. New entries in `content/stack-colours.json` by 014's rules: `MCP` and `Three.js` from Simple Icons 16.36.0 (`000000` each, with the brand source each entry cites); `build123d` is `same: Python` (a Python library, no brand colour found: proposal, as Requests). | [Prop] | unit | — |
| R3 | Window: id `instacad` after Pentimento in the project list (`ALLOWLIST`) and in the layout (DOM and Tab order, 001 R19), home x 2400, y 80, w 560, h 572, demo h 364 (measured: the 16:9 video at 532 px is 299.25 px, the Run row 30.25 px, 10 px between, 12 px padding; the about block 140 px), bar `instacad — agent + live viewer`. No overlap with any window at home; inside the sheet; the sheet size does not change. | [Prop] | unit + e2e | — |
| R4 | Demo area: a muted, inline `<video>` of the recording (16:9, full demo width), a `▶ Run the agent` button and a caption "Reenacted chat · real InstaCAD viewer · no sound". The footer says what the clip shows. A hidden paragraph gives the clip in text (`aria-describedby`); the clip has no audio, so no captions (Codex #8). Without JavaScript the area says "The recording needs JavaScript." and no media loads. Expanded (013 R2), the video takes the height left over, so the Run row and the footer stay in the window (Codex #3). | [Prop] | e2e | — |
| R5 | Loading: the poster (`/sheet/instacad-poster.webp`, the clip's last frame) loads once, when the window first becomes eligible (005 R3 rule: at start too, on a wide view, Codex #4) or is activated. The video (`/sheet/instacad-demo.mp4`, then `/sheet/instacad-demo.webm`) never loads before a press: `preload="none"`, sources added on the first Run. Same-origin files only. | [Prop] | e2e | — |
| R6 | Run: `play()` runs in the press; the clip plays muted and inline from the start. The button follows the state: `▶ Run the agent` (idle), `❚❚ Pause` (playing or starting), `▶ Resume` (paused by the visitor, or a `play()` the browser refused), `↺ Run again` (ended). One status region says "Playing" (only once the media plays), "Paused" and "Recording ended". An error on the video, or on the last source, shows "The recording did not load." and the button becomes `↻ Try again`; an error on the first source falls back to the second (Codex #1). | [Prop] | unit + e2e | — |
| R7 | Visibility (005 R4, 013 R6): the clip plays only while the window overlaps the view (or is the expanded window), no other window is expanded, and the tab is visible. It pauses when one of these stops and goes on from the same time when all hold again. A visitor pause or a reduced-motion pause needs a press to go on (Codex #2). | [Prop] | e2e | — |
| R8 | Reduced motion: nothing plays without a press (the same for all visitors); the poster and the Run button show. A live change to reduce while it plays pauses it (state `▶ Resume`). | [Prop] | e2e | — |
| R9 | Unmount cancels everything: pauses, removes the sources and calls `load()` (stops the download), removes listeners and the gesture claim; a pending `play()` result does nothing after it. A second mount is ignored while mounted; a mount after unmount works. | [Prop] | unit | — |
| R10 | Controls: a native button; keyboard use; a press does not drag the window (005 R8, `ownPresses`). Focus ring as on Pentimento. | [Prop] | e2e | — |
| R11 | Budget: the sheet entry stays under `scripts/sheet-guard.ts` limits (150 KiB total, 100 KiB shell). The shell grows by at most 2 KiB gzip against the same build without 016's window (Codex #9). No third-party URL. | [Prop] | build | — |
| R12 | Counts and docs: every test, comment and doc that says eight windows or five projects says nine and six; README window list, `docs/specs/README.md` row, a ledger entry. | [Prop] | unit + review | — |
| R13 | Windows build: the four path checks in Assumption 6 compare `/`-separated paths on every OS. No behavior change on macOS or Linux. | [Prop] | unit + build | — |
| R14 | Mock: no new mock version. The new window is an owner-requested difference from v0.8 in `compare-vs-mock`; a v0.9 mock is the owner's call (014 boundary "changing the approved mock": ask first). | [Prop] | compare-vs-mock | — |

### Acceptance

- **R1.a** Given the built page, the `instacad` window shows title `InstaCAD`, `2026`, status `In progress`, the
  summary, five chips and one link `repo ↗` to `https://github.com/ballista-dev/InstaCAD` (amended 2026-12-11, owner: the public repo moved to ballista-dev). The summary has at most 20 words
  (015 R6.a) and the blurb fits two lines (015 R6.b).
- **R2.a** Given the chips, each has `--chip-l`/`--chip-d` values; `build123d` has Python's values; every chip meets
  4.5:1 in both themes (014 R5 tests cover the new chips with no change).
- **R3.a** Given the start view (zoom 1, scroll 0), then `[data-win]` has 9 elements; `instacad` is at (2400, 80)
  with the measured w and h (±1/±2 px) and its demo area at the layout's `demoH` (±0.5 px). No two windows overlap.
- **R3.b** Given the card list, then InstaCAD is the fourth project, after Pentimento; clicking it centres the view
  on the window and focuses it (001 R12).
- **R4.a** Given JavaScript off, then the demo area shows "The recording needs JavaScript." and no request for
  `/sheet/instacad-*` happens.
- **R5.a** Given 1280 × 800 (the window is not eligible at start), then no `/sheet/instacad-*` request happens;
  after a navigation to the window, the poster loads once and no video request happens until Run; then the MP4 is
  the `currentSrc`. Given 1920 × 1080, then the poster loads at start and nothing else.
- **R6.a** Given Run pressed, then the video's `muted` and `playsInline` are true, `currentTime` advances, the button
  reads `❚❚ Pause`; a press pauses (`▶ Resume`), another goes on. At the end the button reads `↺ Run again` and the
  status "Recording ended"; a press plays from 0.
- **R6.b** Given both video requests failing (route 404), then the error text and `↻ Try again` show; with the
  route working, Try again plays. Given only the MP4 failing, then the WebM plays.
- **R4.b** Given the window expanded and playing, then the Run row and the footer are inside the window. Given
  another window expanded, then the clip is paused.
- **R7.a** Given the clip playing, when the view pans away (the window leaves the view), then it is paused and
  `currentTime` does not change; when the view comes back, it plays again. The same for a hidden tab
  (`visibilitychange`). Given the visitor paused it, then it stays paused after it comes back.
- **R8.a** Given `prefers-reduced-motion: reduce` at load, then the poster and Run show and the video is paused with
  no source. Given a live change to reduce while playing, then it pauses.
- **R9.a** (unit, jsdom) Given mount, Run and unmount, then `pause` was called, the video has no `src` or `source`,
  and a later `ended` or visibility change does nothing. Given a refused `play()` that settles after unmount, then
  nothing changes; a new mount works.
- **R10.a** Given focus on the Run button, when Enter is pressed, then it plays, focus stays on the button, and the
  window does not move. On a phone (390 × 844, touch), the card's link focuses the window and a tap on Run plays it
  without moving the window.
- **R11.a** `npm run build` prints the guard line under budget.
- **R13.a** On Windows, `npm run build` and `npm test` start (`main` fails both at once), and the guard's fixture
  tests in `tests/unit/sheet-guard.test.ts` pass.

## Approach

- `content/projects/instacad.md`, `content/stack-colours.json` (R1, R2).
- `scripts/sheet-content.ts`: `["instacad", "instacad"]` after Pentimento; a `DEMO.instacad` builder writes the demo
  area HTML (video with `data-*` sources and poster, state line, hidden Run button, caption) and the footer, as Castle
  Wars does (R4). `src/sheet/layout.ts`: the slot (R3).
- `src/sheet/demos/instacad.ts` + `.css`: `mount(el, stop)`, `load()` (poster), `show(visible)`, `unmount()`. Uses
  `ownPresses` and `REDUCE`/`reduced()` from `view.ts`. No timers: the state follows the media events (`playing`,
  `pause`, `ended`, `error`).
- `src/sheet/main.ts`: mount at start; `seen.watch("instacad", s => { if (s.eligible) load(); show(s.visible) })`;
  a press or focus in the window or the card link also calls `load()` (as Castle Wars).
- `public/sheet/`: `instacad-demo.mp4` (copied byte for byte), `instacad-demo.webm` (VP9, CRF 42, from the MP4, no
  audio, 336 KB), `instacad-poster.webp` (last frame, quality 70, 64 KB). Commands in the ledger.
- R13: normalise `\` to `/` in the four checks.
- Tests: `tests/unit/instacad.test.ts` (jsdom, R4 to R9), `tests/e2e/instacad.spec.ts` (R1, R3 to R8, R10),
  `tests/e2e/compact-instacad.spec.ts` (phone), count and id-list updates (R12).
- **Rejected:** an animated GIF (3 MB, no pause, no reduced-motion control); autoplay when in view (the brief:
  nothing plays while idle); a scripted HTML re-creation of the viewer (not the real viewer); a YouTube embed
  (third-party request, G-net); growing the sheet (free space exists).

## Boundaries

- **Always:** say the chat is reenacted and the viewer is real; respect `prefers-reduced-motion`; keep the site
  static; run lint, unit and e2e.
- **Ask first:** deploy (`npm run deploy`, `npm run deploy:live`), push, a PR, a new dependency, a new mock version.
- **Never:** a third-party request; autoplay; claim features the brief does not state.

## Out of scope

- A write-up (Read tab, `/p/instacad/`): the owner can add one later (013).
- Other Windows-only test failures (see the ledger), a mock v0.9, live checks after a deploy.

## Risks

- Safari plays MP4 only with HTTP range requests. Whether Cloudflare's static assets answer `Range` with 206 is
  **Unverified**; check on the live site after a deploy (WebKit e2e on the local preview covers Vite only).

## Open questions

- None that block the build. For the owner: a mock v0.9 with the window (R14), and whether `build123d` should be
  neutral instead of Python's colour (R2).

## Critique

See [`docs/review/spec-016-critique-codex.md`](../../review/spec-016-critique-codex.md).

## Approval record

2026-12-11: The owner asked to "publish a work-sample page on his personal site rargu.dev, matching the format of
the existing work samples" and answered "Yes, build it": write the spec, get the Codex critique, build it, and treat
the request as approval (relayed by the InstaCAD session). No gate (deploy, push, PR) is approved by this.
