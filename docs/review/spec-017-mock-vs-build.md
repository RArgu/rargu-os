# Spec 017: mock vs build

## Pass 1 (Claude, 2026-12-14)

**What was compared** (observed):

| Item | Value |
|---|---|
| Mock | `docs/mockups/rargu-os-v0.8.html`, SHA-256 `6dfac7b9bb76d207295842fa4502b47dd07f41c0e2e47fd9b8edee9c5dd0059b` (matches `docs/mockups/README.md`) |
| Today's site | `npm run build` (the branch's `dist/`, byte-identical to `main`, build-T10.md) served by `npm run preview` on port 4173 |
| Build | `dist-site/` from `npm run site:build` at `68be55e` (no site code changed since), served by `npm run site:preview` on port 4174. The e2e fake email file was in use, so its Email link shows a fake address |
| Sizes | 1440 × 900 (pixel ratio 1) and 390 × 844 (pixel ratio 2.625, touch), light and dark |
| Browser | Playwright Chromium (build 1243), headless |
| Network | Every request to another origin was aborted. The mock asks `fonts.googleapis.com` for Instrument Sans; it was blocked, so the mock's body text uses a fallback font. Nothing was uploaded |
| Script | a copy of the skill's `shot.mjs` that aborts other origins (scratchpad `shot-offline.mjs`), then `pair.py` mock, today, build |

The first state only: the start view after load. Pan, drag, Expand and the phone panel were not compared here; the
e2e tests and the owner preview (T11) cover them.

**Differences, in the skill's order:**

| ID | Where | Difference | Reason |
|---|---|---|---|
| — | Panel, all sizes | The mock has the full side panel (name, text, email line, hints). Today and the build have the half-size panel with the hidden Email button | Owner decision, spec 015 ("half-size side panel, hidden email"); the mock predates it. No mock edit: D7 b makes the accepted 017 build the new baseline (R18) |
| — | Window contents | The mock shows stand-ins; today shows live apps; the build shows still pictures of today's windows | D4 b (stills in 017; live demos in 018 and 019) and R16. The stills match today's first frames, light and dark |
| — | Bar buttons | The build has the new pixel icons, home then Expand. Today has ⤢ and ⌂ glyphs; the mock has one button | D8, accepted by the owner 2026-12-14 |
| — | Phone bar | The build's bar buttons are 44 px; today's are about 20 px | R9.f (touch targets on coarse pointers) |
| — | Crawler still, footer | "58 pages" in the build; today's live demo shows its current count (31 in this shot) | R16: the footer text matches the frame in the still |
| — | Fonts in the mock | Body text in a fallback font | The mock's web font was blocked (no network). Today and the build use the same self-hosted fonts |
| **J1** | Desktop start view | The build centers CastleSiege in the free view: at 1440 × 900 its left edge is about 300 px right of the panel and it starts lower. Today and the mock put it about 30 px right of the panel, near the top, with Castle Wars beside it | Spec text R12 asks only for "100% with CastleSiege in the free view"; centering is the build's choice (`site/src/camera.ts:58-59`, `fit`). **Owner decision.** Recommended: place it as today (left edge 24 px right of the panel, top 24 px), and fit only when it does not fit; a few lines in `startView` |

**What matches** (observed, by eye): the paper and grid in both themes; the window frames, shadows, bars, title
type and chips; the zoom control and minimap place and look; the phone's folded panel ("about ▾") and the minimap
at the bottom right; the dark theme colors in the windows, minimap and panel.

**Proposed fixes:**

| ID | Fix | Needs |
|---|---|---|
| J1 | Desktop start view at today's place, not centered | Owner choice at the T11 preview |

No defect found. No mock edit is proposed (D7 b).

**Limits:** only Chromium; Firefox and WebKit were not shot. Sizes judged by eye. The three screenshots have the same
size, so the side-by-side images scale them equally. Motion, touch and reduced motion were not checked here (the
e2e tests and the owner preview cover them).
