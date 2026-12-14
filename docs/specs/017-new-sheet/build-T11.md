# Spec 017 T11: reviews and the owner preview

- Lead: Claude (Claude Code, desktop app), with the owner present. Builders: Codex `gpt-6.3-astra` (rounds 2 to 8,
  reports linked below). Diagnosis: Codex `gpt-6.2-sol`.
- Date: 2026-12-14. Branch `spec-017-sheet`. Machine: the owner's Windows 11 PC; phone: Galaxy S22+, Chrome 159,
  60 Hz, over USB (`adb reverse tcp:4174`, `adb forward tcp:9222`).

## Reviews and their dispositions

| Review | File | State |
|---|---|---|
| ponytail review | `docs/review/spec-017-ponytail-review.md` | Done before T11 fixes round 1 |
| Codex implementation review, 2 rounds | `docs/review/spec-017-impl-review-codex.md` | Round 1: 9 accepted, closed in `10dc44a`. Round 2: all closed ("Round 2 closure"; `4e76cd4`, `d92aaea`) |
| mock vs build | `docs/review/spec-017-mock-vs-build.md` | Done (pass 1) |
| Go/no-go 1 diagnosis (Sol) | `docs/review/spec-017-gonogo1-sol.md` | The owner followed its order |

## Owner decisions this session (also in the spec Approval record)

1. Codex round 2 findings: "Fix all". J1 start view: "Today's place". R19 old failing tests: "Fix in 017". Open
   question 6 (missing minimap): closed, "I see the minimap. No problem there".
2. B4 (CastleSiege open was slow in the live code): "Fix the live code now", then "Keep investigating"
   (`35adf90`, report `build-T11-fixes2.md` and the B4 section of the spec).
3. Minimap view box split apart: fixed (`d58fc9e`, `build-T11-minimap.md`); the owner: "Both look good".
4. Live deploy of this branch's live site (old browser OS, CastleSiege open fix): "Live site, this branch". Version
   b31ec365, one failed automatic rollback repaired by hand; ledger `docs/ledger/2026-12-14-release-017-T11.md`.
5. Go/no-go 1: "One more fix round", then "Investigate deeper", then Sol's order, then a permanent world layer
   ("Yes, do it"), then "Gate before 020 switch".

## Desktop preview (owner-reported)

| Item | Result |
|---|---|
| Look items 1 to 3 | "1-3 look good" |
| Minimap view box | Was split; after `d58fc9e`: good |
| Expand and Restore feel | Good ("Both look good") |
| Home button | Explained to the owner: it puts the window back at its home place (`site/src/windows.ts`); from the keyboard the camera also moves to keep the button in view (R2-1) |

## Phone (S22+)

| Check | Result | Evidence |
|---|---|---|
| R10.e minimap after load and after rotation | Pass (**observed**, screenshots over adb) | `T11/r10e-load.jpg`, `T11/r10e-rotated.jpg` |
| R14.h Back on an expanded window | Pass (**owner-reported**: "Slides back down with the page still open") | — |
| R13.1 to R13.3 | Pass (owner-reported: "Yes", "Yes", "Yes") | — |
| R13.4 tap during a glide | A tap during the glide stops it; a tap after works. The owner keeps this ("Keep: tap stops the glide") | — |
| Go/no-go 1 | **Not passed; moved to spec 020** (owner). See below | `build-T11-phone-fix.md`, `build-T11-measure.md` |

### Go/no-go 1 history (observed, `node scripts/measure-phone.ts`, portrait)

| Code | Scoring | Runs passed | Notes |
|---|---|---|---|
| Before round 5 | rAF gaps | 13-14/21 | Pans and pinch 1-3 missed near the camera start |
| Round 5 `225abbf` (hint at press) | rAF gaps | 14/21 | 1 missed at frame 6-7 |
| Round 6 `12468d9` (`--ring` and writes only on change) | rAF gaps | 15/21 | Drags clean; pans 1 missed in 2 of 3 |
| Sol's diagnosis `77b327c` | — | — | Replay was about 30 Hz; the counted gap was not the layer build at the press; first move to screen 81-82 ms |
| Measurement at 60 Hz, Chrome dropped frames `0e1d536` | `site` / `none` / `prepared` | 5 / 11 / 13 of 21 | `prepared` (layer kept): pans and pinch 0 dropped in 8 of 9 runs; Expand 1-4, Restore 2, window drag 1 late in 2 of 3 |
| Round 8 `5df306b` (layer kept, one rebuild after zoom) | — | **Unverified** on the phone | The phone was not available. Desktop checks in `build-T11-phone-fix.md` |

Owner decision: the S22+ run of Go/no-go 1 is a gate of spec 020, before the switch-over (spec Go/no-go 1 and
`docs/OWNER_QUESTIONS.md`, 2026-12-14). Known open items for that run: Expand and Restore (View Transition snapshot
cost) and the late drop on window drag.

## Final checks (lead, on `6829931` plus the doc changes)

**observed**, 2026-12-14, while other programs ran on the PC (a game and Discord; CPU load 23 % idle):

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Site unit | `npx vitest run tests/unit/site` | 41 passed |
| Site e2e, Chromium | `npm run site:e2e` | 249 passed |
| Site e2e, all browsers | `npm run site:e2e:all` | 365 passed |
| Live site e2e | `npm run e2e` | 452 passed, 8 failed. Rerun alone: the perf tests (`castlesiege-sheet-perf.spec.ts:265,301,331,494`) passed; `sheet-windows.spec.ts:813` (reduced-motion lean) failed once more, then passed. All are timing tests; **inferred** load from the other programs. Earlier today with a quiet PC: 458 passed, 2 failed (both passed alone) |


## Unverified

- Go/no-go 1 on the S22+ with round 8 (moved to spec 020).
- Safari and Samsung Internet on a real device; 120 Hz screens.
- Expand and Restore frame cost on the phone (no trace of them yet).
