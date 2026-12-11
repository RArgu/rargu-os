# Spec 016: mock vs build

## Pass 1 (2026-12-11)

- **Compared:** mock `docs/mockups/rargu-os-v0.8.html` (SHA-256 `6dfac7b9…059b`, as in `docs/mockups/README.md`) with
  the production build (`npm run build`, `vite preview --port 4174`) of branch `spec-016-instacad` before the first
  commit of the implementation. Chromium headless shell 1248 (Playwright 1.63), device scale 1. The fit view
  (`#zFit`) at 1440 × 900, light and dark. The InstaCAD window alone at 1440 × 900 light, idle and mid-run (the mock
  has no such window). Images in the session scratchpad, not in the repo. The mock loaded Google Fonts (mock only).

| ID | Difference | Reason |
|---|---|---|
| J1 | A ninth window, InstaCAD, at sheet (2400, 80), 560 × 572, in the free top-right space; the minimap shows it; the card lists InstaCAD after Pentimento | Owner decision 2026-12-11 (016 approval record; R3). No v0.9 mock: changing the mock is ask-first (R14) |
| L1 | Everything else that differs (real CastleSiege and quick-tool apps, the half-size panel, Expand controls, chip colours, two-line blurbs, yellow Notes) | Earlier specs (003, 004, 013, 014, 015), as in the 015 pass |

What matches: every other window keeps its home and size (e2e `R7.b nine windows at the layout table's homes and
sizes`). The InstaCAD window uses the same frame as Pentimento: title bar, about block (title, year, status, two-line
blurb, chips, link), demo area with 12 px padding and a `.tb` row, footer in the display font.

No defect found.

Limits: Firefox and WebKit were not shot. Phone views of the new window were checked by e2e
(`compact-instacad.spec.ts`), not by eye. Sizes judged by eye and by the e2e measurements. Motion: the video plays
at its own speed; reduced motion was checked by e2e only.
