# Rebuild: research plan

**Status:** Done 2026-12-13, except the phone test (see [research.md](research.md)). Created 2026-12-13.
**Input:** [feature-inventory.md](feature-inventory.md).
**Output:** `docs/rebuild/research.md` with the findings, one recommended way to build the site, and speed budgets.
**After that:** the rebuild spec (spec 017, `spec-driven` skill: spec, Codex critique, your approval, tasks), then
the rebuild. A Codex subagent with the model `gpt-6.3-astra` ("Codex Astra 6.3") does the rebuild work (owner,
2026-12-13).

## Goal

Find how to build the site again so that pan, zoom, drag and expand are fast and predictable on a desktop and on a
phone, with the least tooling.

## What we know before the research

1. Download size is not the problem. The first view is about 187 KiB, and the entry script is 18.7 KiB (observed on
   the live site, 2026-12-13).
2. The site is already HTML first. The build writes the project text into `index.html`, the text and links show
   with no JavaScript, and there is no UI framework (observed: `scripts/sheet-content.ts`, `package.json`).
3. The four problems come from the interaction code that runs after the page loads (feature-inventory.md, "Your four
   problems"). This is derived from the code and is not measured yet. Q1 measures it.
4. So most of the research is about interaction methods and browser features. The tooling question is smaller:
   what is the least tooling that still builds the site.

## Research questions

| ID | Question | What to find | Answers |
|---|---|---|---|
| Q1 | How fast is the site today? | Frame times and input delay for pan, pinch, drag, Expand and Restore on desktop Chrome, desktop Safari, Firefox and your Samsung Galaxy S22+ (Chrome and Samsung Internet). Tools: Chrome DevTools Performance panel, the Long Animation Frames API, Safari Web Inspector timelines, `chrome://inspect` remote debugging for the phone. | The baseline, and the budgets for the rebuild |
| Q2 | How do fast canvas web apps pan and zoom a sheet with no edges? | Study tldraw, Excalidraw, xyflow (React Flow), Figma and FigJam (their engineering posts), and canvas-style portfolio sites. Compare three methods: native scroll on a large element (today), one CSS transform on a "world" element, and drawing on `<canvas>` or WebGL. Also: sharp text after a zoom, a grid that repeats with no end, a minimap with no edges, skipping off-screen windows (`content-visibility`), and no layout reads in move handlers. | D1, S1 to S10, S15 |
| Q3 | What makes a drag feel 1:1? | Input-to-paint delay, `getCoalescedEvents()`, `getPredictedEvents()`, `pointerrawupdate`, transform-only motion, layer hints, and pausing live content while a window moves. (D2 is decided: drag only, no lean, throw or wobble.) | W2, W6, W7 |
| Q4 | How to expand and restore a window with no jump? | Compare same-page View Transitions (`document.startViewTransition`), cross-page view transitions (`@view-transition { navigation: auto; }`), FLIP with one uniform scale and a clip, and no animation. Check the support in Chrome, Samsung Internet, Safari and Firefox on 2026-12 (**Unverified** today). Check each method with live content inside (canvas, video, an app in an iframe). | D5, W11 |
| Q5 | How do canvas apps on phones split pan, window drag and touches inside a window? | Study tldraw, Figma and Excalidraw on phones, and map pages ("use two fingers to move the map"). Phone browser details: `touch-action`, the visual viewport, toolbars and `dvh` units, safe areas, fixed elements. Android Chrome and Samsung Internet first (your phone), then iOS Safari for other visitors. Find why the minimap does not show on your phone. | D3, S2, S9, N7 |
| Q6 | How to show a live app in a window at low cost? | One `<iframe>` per app page (D4: CastleSiege, Paint, Music, Notes). Check: memory and start time of an iframe, pointer events at the iframe edge during a drag (a cover element is usually necessary), `loading="lazy"`, focus, Tab and Esc, and messages between the page and the iframe (`postMessage`). Which parts of the current app host each app page still needs (files, menus, dialogs). | D4, A1 to A8 |
| Q7 | What is the least tooling that still builds the site? | Compare three ways. a. No build step: plain HTML, CSS and JavaScript modules, with types in JSDoc comments that `tsc` checks. b. Vite, as today, with fewer plugins. c. A static site generator (for example Astro or Eleventy). For each: lines of build code, build time, output size, how the 10,880 lines of TypeScript app code build, how the project Markdown becomes HTML, and how to keep "no third-party request". A new tool is a new dependency (`AGENTS.md`, "Ask first"). | B1, B2, C1 to C7 |
| Q8 | How do fast sites stay fast on a desktop and a phone? | General practice for static sites: HTML first, little JavaScript, fonts (woff2, preload, `font-display`), images (AVIF, WebP, sizes), cache headers, the Speculation Rules API for the resume and project pages, back/forward cache, no layout shift. Core Web Vitals targets (LCP, INP, CLS). | Budgets, B4, B9 |
| Q9 | How to keep keyboard and screen reader access on a canvas with no edges? | Keyboard pan, focus reveal, Tab order, reduced motion, with a transform-based sheet. | S8, S14, S17, W10, W12 |

## Method

1. **Reading.** Use primary sources first: MDN, web.dev, developer.chrome.com, the WebKit blog, Baseline and caniuse
   data, the docs of the tools in Q7, and the source code and posts of tldraw and Excalidraw. Record each finding
   with its URL and a claim label (observed, derived, inferred, **Unverified**). Use the `deep-research` skill for
   Q2, Q4 and Q5, which need many sources.
2. **Spikes.** Write small test pages: plain HTML and one script, with no build step. Put them in `tools/spikes/`,
   which is local only (git-ignored, spec 010). A spike is for measurement only. The rebuild does not copy it.
   - **Spike 1 (Q2, Q3):** a sheet with no edges and nine stand-in windows (one with a canvas animation, one with a
     video). Transform-based pan and zoom, drag with no throw (D2), minimap.
   - **Spike 2 (Q4):** Expand and Restore with a View Transition and with FLIP, with a live canvas inside.
   - **Spike 3 (Q5):** phone model D3 b (your choice), with a as the comparison, on your S22+.
   - **Spike 4 (Q7):** one project window and the resume page, built with no build step and with Vite and one
     content plugin. Compare the lines of build code, the build time and the output size.
   - **Spike 5 (Q6):** CastleSiege in an `<iframe>` inside a window that you can drag (D4 b).
3. **Measurement.** Measure each spike in the same way as the Q1 baseline, on desktop Chrome, desktop Safari,
   Firefox and your S22+ (Chrome and Samsung Internet). Emulation is not enough for touch and for speed.
4. **Report.** Write `docs/rebuild/research.md`: the findings for each question, the recommended way to build, the
   budgets, and the risks. Show you the spikes on the devices.
5. **Plan.** Write the rebuild spec for your approval.

## Draft budgets (the research confirms or changes them)

- Pan, pinch and drag: no dropped frames on your S22+, at its screen refresh rate.
- Expand and Restore: no frame over 33 ms, and no visible jump at the end.
- First view: LCP under 1.5 s on a "Fast 4G" profile. INP under 100 ms. CLS 0.
- JavaScript and CSS before any app starts: at most today's entry, about 27 KiB compressed (script 18.7 KiB, CSS
  5.6 KiB, three small chunks, observed on the live site). Apps load only on use.

## Answers from you

1. Feature inventory: D1 to D5 and D7 answered. D6 and the feature rows are open. A row with no answer uses the
   suggestion.
2. Phone: Samsung Galaxy S22+ (2026-12-13). I test it in Chrome and in Samsung Internet.
3. "Astra 6.3" is the Codex model `gpt-6.3-astra`, for subagent work (2026-12-13). Observed: Codex CLI 0.171.0 on
   this PC lists `gpt-6.3-astra` in `~/.codex/models_cache.json`.
4. Optional: other sites with a feel that you like, canvas or not.

## Not in the research

- New content, write-ups and the live tools of specs 011 and 012.
- A new look. The look stays as approved on 2026-10-22: Pixel Operator, the 16-color palette, the cream sheet with a
  grid, plum title bars, hard shadows. Tell me if you want to change it.

## Risks

- **CAUTION:** An emulated phone is not a phone. Measure on your S22+ before a decision on D3.
- With no sheet edges, "fit", "Reset page" and the minimap need a new meaning (feature-inventory.md S7, S9, N6).
- The S22+ has a 120 Hz screen (inferred from the model's published specs, **Unverified** on your phone's
  setting). At 120 Hz a frame has 8.3 ms, so the drag budget is stricter than 60 Hz.
- A cut feature also cuts its tests. The CastleSiege engine and bot tests stay.
