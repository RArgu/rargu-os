# Spec 019: app windows vs today's site (compare-vs-mock)

- Lead: Claude, 2026-12-15, branch `spec-019-apps` at `ea0a26b` plus the uncommitted T8 changes.
- Today's site: `npm run build` and `vite preview` on port 4183. New site: `site:build` and `vite preview` on 4184. Both
  with the email fixture.
- Method: headless Chromium, 1440 × 900, reduced motion, light and dark. A press on the app in the panel, Start for
  CastleSiege, then a screenshot of the window. Pairs (today left, new right):
  `docs/review/spec-019-apps-vs-live/pair-<scheme>-<app>.png`.

## Result (observed, by eye on each pair; sizes measured)

| Window | Size today / new (px) | Differences | Reason |
|---|---|---|---|
| CastleSiege | 620 × 631 / same | Bar icons and order; board and text up to 0.5 px higher | 017 D8; the window's place on the sheet (**inferred**) |
| Paint | 434 × 350 / same | Bar icons; Expand is new | 017 D8; R10 |
| Music | 556 × 348 / same | Bar icons; Expand is new | 017 D8; R10 |
| Notes | 424 × 364 / same | Bar icons; Expand is new; no focus ring on the text | 017 D8; R10; the ring was a **defect** of T6 |

Menu rows, tools, texts, colours, the live area sizes and both themes match. The Notes ring was fixed after the pictures:
text fields keep their ring after a pointer start, with a test. The pairs show the state before that fix.

Not compared: open menus, dialogs, a game in play, and a phone.
