# 019 T9 build report

| Provenance | Value |
|---|---|
| Builder | Claude (lead), Opus 5.5 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `ea0a26b` (T7); first fixes in `0f5092e` |
| Machine | Windows 11, Git Bash, Node v24.15.0 |

**Status:** reviews and fixes done. **Open: the owner's preview (R2.a, R10 feel).** T9 stays unchecked until then.

## Reviews

- `ponytail-review`: `docs/review/spec-019-ponytail-review.md`. 3 findings: 2 fixed, 1 left to the owner.
- Codex, two rounds: `docs/review/spec-019-impl-review-codex.md`. Round 1: 11 findings, 10 fixed (2 in part), 1 moved to 020.
  Round 2: 6 findings, all fixed (1 in part). Codex has not seen the round 2 fixes.
- Comparison with today's site: `docs/review/spec-019-apps-vs-live.md`. Sizes equal, both themes match; one defect, fixed.

## Final checks (observed)

- Lint passes; unit 1,096 passed, 1 skipped.
- `site:e2e:all`: 2,141 passed, 296 skipped, 1 failed: `windows.spec.ts:273` (edge scroll, spec 017) in WebKit, 273 px in 1 s,
  limit 336. It is load: with 8 workers it failed 19 of 40 without and 21 of 40 with the round 1 fixes; alone 20 of 20 passed.
- Sizes (gzip, limit 45 KiB): CastleSiege 25,350, Paint 20,394, Music 27,806, Notes 15,459 bytes. Worker 5,135 (15 KiB).
- Start, median of 5 (limit 1,500 ms): CastleSiege 556, Paint 591, Notes 585, Music 1,296 ms. Hard reply drawn at 1,170 ms of
  the pan, no task over 50 ms.
- `node scripts/measure-phone.ts --dry` (desktop, no phone): 21 of 21 runs pass, 0 dropped frames.

Deviations:
- `scripts/measure-phone.ts` failed 12 of 21 dry runs, because the start control now lies over the still (R9). It touches the same
  point as before and now accepts that control there. What it measures is the same.
- Visible, not named in the spec: no second box around Start; no focus ring after a pointer start until the first key or until
  the focus leaves the app (text fields keep theirs).

Worked around: none.
Hindsight: run `measure-phone.ts --dry` in each spec that changes the windows.

## For the owner

1. On a phone, each app page is 10 to 11 px taller than its window, so it scrolls by that much. Keep it, or scale about 4 %?
2. Keep the two visible changes above?
3. Delete the host functions that no app uses (about 40 lines)?
4. Screen readers do not hear which menu items are checked. Fix in 019, or later?

**Unverified:** real Safari (sound above all), a real phone, and the CPU load of the bot Worker on a phone.

## Handoff
- Branch and head: `spec-019-apps`, the commit that adds this report. Not pushed.
- Done: T1 to T8; T9 reviews, fixes and comparison.
- Not done: the owner's preview; the S22+ frame gate and the phone trial (gates of 020); push and PR (G-push).
- Files touched: `site/`, `tests/`, `docs/`, `playwright.site.config.ts`, `scripts/measure-phone.ts`.
- Next step: phone session: `docs/handoffs/2026-12-15-spec-019-phone-session.md`.
