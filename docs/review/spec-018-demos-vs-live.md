# Spec 018: demo windows vs today's site (compare-vs-mock)

- Lead: Claude, 2026-12-14, branch `spec-018-demos` at `b1a8b86`.
- Today's site: `npm run build` and `vite preview` on port 4173 (the live site's code, `dist/` identical to `main`,
  build-T6). New site: `site:build` and `site:preview` on 4174. Both with the email fixture.
- Method: headless Chromium, 1440 × 900, reduced motion (stable end states), light and dark. For each demo window: a
  press on its project in the panel, 1.5 s, then a screenshot of the window element. Pairs (today left, new right) in
  `docs/review/spec-018-demos-vs-live/pair-<scheme>-<n>.png` (0 Castle Wars, 1 Pentimento, 2 InstaCAD, 3 Crawler,
  4 Insider).

## Result (observed, by eye on each pair)

| Window | Size today / new (px) | Differences | Reason |
|---|---|---|---|
| Castle Wars | 600 × 522 / 600 × 522 | Bar icons and order (Home, Expand) | 017 D8 (owner accepted the new icons 2026-12-14) |
| Pentimento | 600 × 612 / 600 × 612 | Bar icons | 017 D8 |
| InstaCAD | 560 × 572 / 560 × 572 | Bar icons | 017 D8 |
| Crawler | 680 × 499 / 680 × 500 | Bar icons; window 1 px taller | 017 D8; the 1 px is the 017 window height (not a demo change), **inferred** |
| Insider | 680 × 528 / 680 × 528 | Bar icons | 017 D8 |

Demo areas, texts, controls, chips, footers and both themes match. No difference needs a new owner decision. The
owner still sees the running demos (not only end states) at the T7 preview.
