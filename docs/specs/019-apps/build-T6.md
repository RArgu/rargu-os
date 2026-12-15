# 019 T6 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `a6062c0` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, lint and offline checks passed. All 60 replies matched the original bot. Changes are uncommitted.
**Unverified** — T6 stays unchecked until the lead runs the build and suites (`tasks.md:3–12,35–37`).

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff`. App paths start at `site/apps/castlesiege/`.

- `site/app-entries.ts:2` adds `/apps/castlesiege/`. `page.ts:1–10` uses 616 × 427 px, including the menu.
  The host scales the desktop layout. The copy keeps `VENDOR.md` and removes the old launch, lesson and phone paths.
- `main.ts:481–585,769–816,932–937` starts the module Worker on the first bot turn and reuses it.
  Cancellation ends the Worker and clears the reply timer. Open replaces the game only after replay succeeds.
  `bot-worker.ts:14–27` calls the copied search. A load failure uses the original console notification (`src/sheet/host/load.ts:309`).
- `music.ts:1–54` loads the player and each song on demand. T5 handles the clock and output.
  `styles.css:113–116,332–334` stops slides and respects reduced motion. `../host/page.css:5–10` pauses the victory animation.
- `tests/unit/site/bot-worker.test.ts:14–76` checks both file trees and all replies against the original.
  `tests/fixtures/site-castlesiege.ts:11–75` supplies 20 legal positions, including a repetition that rules out a move.
  The browser case sends the same 60 inputs to the built Worker.
- `site/checks.ts:137–156` requires one Worker of at most 15 KiB gzip. `tests/unit/site/checks.test.ts:153–170` checks both failures.
  The page test admits both songs. Touch and Expand remove app registration from their test frames. Expand also checks Tab through Start.

## R2.b. CastleSiege controls and expected results

**Observed** — The references are `src/apps/castlesiege/main.ts:98–198,302–491,614–1138` and `tests/e2e/castlesiege-sheet.spec.ts:73–1250`.
The last column gives lines in `tests/site-e2e/castlesiege.spec.ts`. Each port names its old case. Ctrl also accepts Command.

| Control and shortcut | Expected result | Test lines |
| --- | --- | --- |
| Board, arrows, Enter, Space, Esc | Start White against Easy, Balanced. Select, show targets, move, attack or clear selection. Keep 63 cells and six diagrams. | 140–195,900–1015 |
| Moves, Taken, turn, status | Preview a move. Click the board to return. Show captures. Only the list scrolls on a reply. | 345–395,826–928 |
| Game → New Game…, F2, side or victory New Game | Choose bot or two players, White or Black. Black lets the bot start. OK starts fresh. Cancel, × or Esc keeps the game. | 285–343,398–419,784–801,931–973 |
| Bot level in New Game | Choose Easy, Normal or Hard above the dialog by pointer or keys. Esc closes one level. | 285–343 |
| Game → Undo, Ctrl+Z, side Undo | Return to the human turn or undo one hot-seat move. Disable both controls at the start. | 345–395,730–801 |
| Game → Flip board | Reverse the view and check the item. Open resets it. | 345–395,398–457 |
| Game → Save…, Ctrl+S, File name, Enter, Cancel, Download, Dismiss | Offer game.siege. Add the extension. Download the same bytes again from the link. Saving keeps the Close question. | 398–457 |
| Game → Open…, Ctrl+O, picker, OK | Restore settings, history and pieces. Keep the game on cancel or error. Accept 500 moves and 8 MiB. | 398–505,623–679 |
| Game → Close, Close, Cancel, Esc | Ask only with moves. Cancel keeps them. Return to the still and focus Start. Restart fresh. Direct Close reloads. | 507–553 |
| Options → Opponent → Bot, Hot-seat | Keep the position and history. Cancel the pending reply on Hot-seat. | 345–395,681–782 |
| Options → Bot level, Bot style | Check Easy, Normal or Hard and Defensive, Balanced or Aggressive. Use changes on the next search. | 198–282,681–717 |
| Options → Music | Start silent. Loop the theme and play victory once on a win. Off stops either. Pause while unseen, including during load. | 1021–1225 |
| Victory, Look at the board, Esc | Show the winner and reason. Dismiss to see the final board. Reduced motion stops slides, drop and flash. | 931–1015 |
| Help → Play online ↗, About, OK | Open a separate tab or show the credit and return focus. No rules items. The test intercepts the external tab. | 198–282 |

## Commands and results

**Observed** — I used `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json` for project checks.

- `git status --short --branch`, `git rev-parse --short HEAD` and `node --version` confirmed a clean start and the base.
  Git warned about its global ignore file. `git diff --check -- site tests` and `git diff --exit-code -- src scripts` passed.
- `npx.cmd tsc --noEmit`, `npm.cmd run lint` and `npx.cmd prettier --check site/apps/castlesiege/index.html` passed.
- `node --input-type=module` matched all 11 AI and engine files and both songs by value.
  The message handler matched 20 states × 3 levels. Replay accepted 500 moves and rejected 501 and an illegal last move.
  The size fixture passed at 10,955 bytes and failed at 21,861 bytes and with no Worker.
- Offline Chromium 153 through a Node pipe fit 1280, 761, 390 and 360 px. At 360 px, pointer and keyboard chose Hard and Normal.
  A bot reply, Undo, Hot-seat and canceled Close passed. The audio clock held at 0.288 s. A hidden win stayed silent until return.

## Deviations and workarounds

**Observed** — The probes used in-memory TypeScript, local assets, a data URL for the Worker and a substitute icon map.
The shell needed `--single-process --js-flags=--jitless`. A blob Worker on the blank test page triggered the load error.
The probes did not use the production bundle.

## Hindsight and handoff

**Observed** — Register the test listener before the game's message handler. Otherwise the reply reaches the delay before the test holds it.
Lines 556–782 test both phases. `tests/site-e2e/audio.ts:24–186` shares T5's probe and skips sound checks only where Web Audio is absent.

**Unverified** — I did not run esbuild, Vite, Vitest, Playwright or a visual comparison.
The lead runs `npm test`, `npm run site:build`, `npm run site:e2e:all` and `npm run e2e`.
Check real sizes, native file dialogs and downloads, and all three browsers. T9 owns the visual comparison.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint passes; unit 1,096 passed, 1 skipped; `site:e2e:all` 1,733 passed, 268 skipped, 0 failed.
- **observed** Sizes (gzip): CastleSiege page 25,201 bytes (limit 45 KiB), bot Worker 5,135 bytes (limit 15 KiB).
- **observed** Fixed by the lead: at each phone start the page scrolled down 10 px and cut the menu row, because the game
  called `root.focus()` without `preventScroll`. The new start check gives 10 on the old code and 0 now.
- **observed** Also changed by the lead, not named in the spec: Start has no second box around it, and a start by pointer
  shows no focus ring until the first key (`focus` message: `pointer`). The owner can reject either one.
- **observed** Changed check: `camera.spec.ts:387` expected the still's `IMG` at its touch point. CastleSiege now has its
  start control there (R9), so the check accepts anything in the live area. The pan and pinch checks are the same.
- **observed** On phones the sheet's title bar is taller, so each app page is 10 to 11 px taller than its frame and scrolls by
  that much. Scaling by height was tried and removed: it is beyond R10. **Owner choice:** keep, or scale about 4 %.
- **Unverified:** sound in real Safari (Playwright's WebKit for Windows has no Web Audio), and a real phone.
