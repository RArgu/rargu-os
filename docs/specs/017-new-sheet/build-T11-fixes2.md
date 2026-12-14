# 017 T11 fixes, round 2

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `d92aaea` |
| Machine | Owner's Windows 11 PC |

**Observed** with `git diff` and the checks below — A1 to A8 and B1 to B3, B5 and B6 have changes and tests.
Lint and TypeScript passed. B4 stays open for the owner. The measured task exceeded the limit.
The held window still follows the pointer from the press. Only edge scroll waits for 15 px (`site/src/windows.ts:167-179,204-220`).

**Unverified** — Vitest stopped before collection. The lead runs the builds, the suites and the preview checks.
The direct Node checks below used source modules and fixture data. They do not establish a browser or production result.

## A1. Keyboard activation of Home (R2-1)

**Observed** with `git diff` — `site/src/windows.ts:126-134,143-155` resets the window and checks its visibility for a focused Home button with zero click detail.
Pointer clicks still reset the window without that camera check.

**Test** — `tests/site-e2e/minimap.spec.ts:101-139` repeats the 5,000 px InstaCAD drag for Home, Enter and Space.
Each case checks focus, button and window visibility, and the exact home coordinates.
The direct CastleSiege check moved the focused button's window to screen x = −4,575 before the fix and 425 after it.

## A2. Focus under the minimap (R2-2)

**Observed** with `git diff` — `site/src/main.ts:134-152` saves the control boxes in sheet pixels on resize. It skips the expanded window.
`site/src/windows.ts:13-19,65-110` projects the focused control with the current window position and camera.
For focus on the region itself, it uses the region center. The move handler reads no layout.

**Test** — `tests/site-e2e/minimap.spec.ts:141-170` uses 1280 × 800 and 20% zoom.
After 25 Alt + Down presses, the window overlaps the map but Home is clear. The camera must stay still.
Four more presses would put Home behind the map. The test checks focus and `elementFromPoint()` at its center.
`tests/site-e2e/keyboard.spec.ts:129-160` retains the small steps without a pan.

## A3. Restore after a resize (R2-3)

**Observed** with `git diff` — `site/src/expand.ts:103-124` compares camera coordinates and zoom before Expand and after Restore.
Only a changed camera triggers the visibility check, after the window leaves the top layer.
`site/src/main.ts:201` passes the existing reveal function from `site/src/windows.ts:187-190`.

**Test** — `tests/site-e2e/expand.spec.ts:488-517` drags CastleSiege 680 px left at 1280 × 800.
The drag ends below the panel so Expand remains clickable. The test pauses the clock until release to exclude edge scroll.
It verifies the unchanged camera, expands, resizes to 390 × 844 and presses Escape. The focused Expand button must be fully visible.
The no-resize and landscape tests at `tests/site-e2e/expand.spec.ts:363-432,469-486` are unchanged.

## A4. Phone measurement result (R2-4)

**Observed** with `git diff` — `scripts/measure.ts:27-58` rejects missing View Transition support when motion is on.
Only reduced motion can yield `instant`. The summary counts each missing sample against the planned total.
`scripts/measure-phone.ts:245-275` prints separate totals and sets the process exit code from that summary.

**Test** — `tests/unit/site/measure.test.ts:23-76` replaces the old unsupported-browser `instant` expectation with the required error.
It tests a complete run, six missing animations, six instant results and a failed instant result.
R14.g still permits the site's instant fallback.

## A5. Rejection and cleanup errors (R2-5)

**Observed** with `git diff` — `site/checks.ts:94-110` accepts a removal function that defaults to `rmSync`.
On cleanup failure an `AggregateError` keeps both errors and names both in its message.
Successful cleanup still rethrows the original rejection.

**Test** — `tests/unit/site/checks.test.ts:47-56` injects `EBUSY` and checks the leak message, file name, cleanup error, target directory and options.
The existing successful cleanup checks remain at `tests/unit/site/checks.test.ts:33-45,88-102`.

## A6. Recorder cleanup (R2-7)

**Observed** with `git diff` — `scripts/measure-phone.ts:139-184` stops the recorder in `finally` after input, the animation wait or the final frame.
It removes the listener, cancels the frame and restores the original transition method.
The command guard at `scripts/measure-phone.ts:4-19,278-299` keeps Playwright and command arguments out of unit test imports.

**Test** — `tests/unit/site/measure.test.ts:78-114` runs the real recorder callback with a simulated page and failing touch session.
It checks that the wrapper was installed, the input error propagates, the original method returns and frame 42 is canceled.

## A7. Required project lists (Codex 13, R1.b)

**Observed** with `git diff` — `site/build-page.ts:69-89` validates the parsed list value directly.
A missing `links` or `stack` field stops the build. An explicit `[]` passes.

**Test** — `tests/unit/site/build-page.test.ts:26-53` removes each of `summary`, `links` and `stack` from a complete fixture.
It checks the exact file and field in each error. The positive case loads six projects with both lists empty.

## A8. Desktop start view (J1, R12)

**Observed** with `git diff` — `site/src/camera.ts:58-68` places CastleSiege 24 px inside the free view at 100% when it fits there.
It retains the capped fit for tighter desktops and the 16 px phone margins.
Load, resize and Reset use the same start view at `site/src/main.ts:47,152,209-212`.

**Test** — `tests/site-e2e/camera.spec.ts:94-144` adds the exact zoom and both offsets within 1 px at 1280 × 800 and 1440 × 900.
`tests/unit/site/camera.test.ts:72-87` checks the new corner and a desktop with only 23 px to spare.
The previous assertions allowed centering. I kept them and added the owner's stricter position checks.
Reset and rotation retain their start comparisons at `tests/site-e2e/panel.spec.ts:89-120` and `tests/site-e2e/expand.spec.ts:469-486`.

**Derived** — The approved R12 origin is the free view's corner, already inset from the panel and screen.
I used `docs/specs/017-new-sheet/spec.md:58-59,88,375-378` for the exact offsets in J1 at `docs/review/spec-017-mock-vs-build.md:30`.
New screenshots remain **Unverified**.

## B1. Windows email scanner paths and command (R19)

**Observed** with `git diff` — `scripts/check-no-email.ts:10-11,60-64` compares the entry path as a file URL.
The scanner still returns native paths. The build plugin at `scripts/check-no-email.ts:36-58` is unchanged.

**Test** — `tests/unit/check-no-email.test.ts:33-42` checks both full paths with `join`.
The command cases at `tests/unit/check-no-email.test.ts:48-93` retain their output and status checks, including `--tracked`.

## B2. Stylesheet names on Windows (R19)

**Observed** with `git diff` — `tests/unit/demo-contrast.test.ts:22-25,435-459` uses `posix.join` for module identifiers.
It still uses native paths for file reads.

**Test** — `tests/unit/demo-contrast.test.ts:526-536,544-603` keeps the order assertion and all five tests that alter CSS.
The direct check found eight sheets with forward slashes. Both the demos and Insider overrides reached their intended sheets.

## B3. Search timeout (R19)

**Observed** with `git diff` — Only the timeout at `tests/unit/castlesiege/ai/alphabeta.test.ts:373-399` changed to 15,000 ms.
The test retains the four positions, four depths, four seeds and exact move comparison.

**Test** — The direct Node check compared all 64 move pairs in 6,007.67 ms. All matched.
This exceeds the old 5,000 ms timeout. The time under Vitest remains **Unverified**.

## B4. CastleSiege import above 200 ms (R19, owner decision needed)

**Observed** with `Select-String` — The saved Chromium failure reports 250.868 ms for the illegal final move.
See `test-results/castlesiege-sheet-perf-R10-b7c3f-an-error-and-the-game-stays-chromium/error-context.md:15-20` and `docs/specs/017-new-sheet/build-T10.md:97-99`.
`tests/e2e/castlesiege-sheet-perf.spec.ts:185-197,244-245,475-545` measures overlapping renderer main-thread tasks at 4× CPU slowdown.
I found no incorrect threshold or fixture. I left the test, the 500 moves, the 200 ms limit and `src/` unchanged.

**Observed** with `Get-Content` — `src/apps/castlesiege/main.ts:929-941` calls synchronous `readSave` before the error dialog.
`src/apps/castlesiege/session.ts:50-59,175-192` replays the moves sequentially.
`src/apps/castlesiege/engine/core.ts:631-637` copies the previous position counts on each successful move.
The direct check found 124,527 prior entries across the first 499 moves. Move 500 failed with `NOT_YOUR_PIECE`.

**Inferred** — Replay and the error dialog are candidates for the long task. The saved failure has no event trace to assign the time.
**Unverified** — The precise Chromium cause needs the longest task's trace. The owner controls any change to live code or the limit.

## B5. Tap after dragging Pentimento (R19)

**Observed** with `git diff` — `tests/e2e/compact-sheet.spec.ts:572-614` waits one frame per touch and 200 ms before release.
The helper applies only to B5 and B6. The test now checks that the first tap opens the card before tapping Pentimento.
It retains all eight moves, the y = 0 check, the lower bar, resize and final clearance checks.

**Inferred** — The fast release can suppress the next tap, as the lead observed in `docs/specs/017-new-sheet/build-T5.md:122-133`.
The saved failure waited for a hidden Pentimento button at `test-results/compact-sheet-the-inset-fo-8dd1c-its-title-bar-below-the-bar-mobile/error-context.md:19-33`.

## B6. Tap after a one-finger pan (R19)

**Observed** with `git diff` — `tests/e2e/compact-sheet.spec.ts:664-700` uses the same helper for the ten-move pan.
It retains the scroll assertion before release, the single tap, Escape, the nearest project and the unchanged view checks.
The saved failure shows `aria-expanded="false"` at `test-results/compact-sheet-R12-b-009-R7-1b271-eps-the-mark-and-the-scroll-mobile/error-context.md:15-25`.

**Derived** — The pause also clears the 80 ms glide sample window in `src/sheet/view.ts:394-399`.
**Unverified** — The lead must confirm both mobile tests in Chromium.

## Commands and results

**Observed** in PowerShell at the repo root. The Node checks used the fixture and offline npm settings.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet`, head `d92aaea`. Git warned that it could not read the global ignore file. |
| `node --version`, `npm.cmd --version` | Exit 0. Node `v24.15.0`, npm `11.12.1`. |
| `Get-Content`, `Get-ChildItem`, `Get-Command`, `Select-String`, `git grep`, `git diff`, `git diff --stat`, `git diff --numstat` | Inspected instructions, reports, failures, source, tests and changes. `rg` was unavailable. |
| `node node_modules/prettier/bin/prettier.cjs --write (git diff --name-only -- '*.ts')` | Exit 0 twice. Formatted the 20 changed TypeScript files. |
| `npm run lint`, `npx vitest run tests/unit/site` | Exit 1 each. PowerShell rejected the unsigned `npm.ps1` and `npx.ps1` launchers. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `npx.cmd vitest run tests/unit/site` | Exit 1 before and after the fixes. Vitest stopped at config load. Zero tests ran. |
| `npm.cmd run site:e2e -- --list \| Select-Object -Last 2` | Exit 0. `Total: 309 tests in 11 files`. Discovery only. |
| `npm.cmd run e2e -- --list compact-sheet.spec.ts castlesiege-sheet-perf.spec.ts \| Select-Object -Last 2` | Exit 0. `Total: 27 tests in 2 files`. Discovery only. |
| `git diff --check` | Exit 0. No whitespace errors. |

**Observed** — esbuild reported these errors on both Vitest attempts.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
```

Automatic approval review rejected both Vitest retries with `Rejected("approval request failed")`. It gave no further reason.

### Direct checks

**Observed** — I ran inline assertions with `node --input-type=module`. I used jsdom, fixture files and simulated frames.
Some checks used Node's TypeScript stripping for individual functions. Node printed its experimental warning.
For B3 and B4, a process-local Node resolver matched the game's import names to its TypeScript sources.

- A1–A5, A7 and A8 exited 1 before the fixes and 0 after them. The extended check also exited 0.
  At 20% zoom the covered case ended at (1100, 649.2) before and (673, 358.5) after.
  The cached geometry checks passed for Alt + Down, Home and a focused button click with layout reads set to throw during movement.
  Small steps kept the camera at widths 1280, 761, 390 and 360.
- A3 moved the restored button center from x = −27.88 to 364.76. Simulated rotation and unchanged camera checks passed.
  A8 changed the two desktop positions from (425, 96.5) and (505, 146.5) to (214, 48).
- A4 returned `instant` before the fix. The new summary gave 15/21 and exit 1 without support and motion on.
  With support it gave 21/21 and exit 0. Reduced motion gave 15/15 and 6/6 instant, exit 0, with or without support.
- A5 retained the email error with `EBUSY` and the 35,637-byte gzip fixture rejection with `EPERM`.
  A7 now reports the file and missing key. All six empty-list fixtures loaded.
- A6 compared the recorders from `git show HEAD:scripts/measure-phone.ts` and the working tree, exit 0.
  The old recorder left the wrapper, one frame and the listener installed. The new recorder cleared all three.
  A second check imported `record` and passed for failure during input, the wait, frame evaluation and a normal return.
- B1 before the fix, `node scripts/check-no-email.ts tests/fixtures/sheet-content/email.json --email tests/fixtures/sheet-content/email.json` exited 0 without output.
  The direct fixture check after the fix exited 0. The child processes gave `clean` (0), `LEAK in 2 file(s):` (1), missing path (1) and malformed file (1).
  Native paths matched. The `--tracked` case remains for Vitest.
- B2 and B3 exited 0 with the results above. B4 exited 0 for the fixture checks.
  Unthrottled Node times were 35.34, 24.11 and 25.38 ms for the legal file and 26.74, 27.64 and 25.55 ms for the illegal file.
  These times exclude the browser and dialog.
- `node:zlib` with `git show HEAD:<path>` compared separate gzip sizes of the normalized `site/src/` files, exit 0.
  The sum rose from 19,599 to 20,096 bytes. **Unverified** — Go/no-go 2 measures the production assets against 27,648 bytes.
  The last verified build was 11,030 bytes at `docs/specs/017-new-sheet/build-T11-fixes.md:208`.
- The report check with `marked` and Node assertions first exited 1 for an out-of-range B2 citation.
  After correction it exited 0. It checks 14 item sections, citations, tables, whitespace, the handoff and all 21 paths.

Deviations: B4 stays open under the owner's stop rule. No change to the approved spec or live source.

Worked around: None. I used no alternative server, sandbox change or repository copy.

Hindsight: A window can overlap the minimap long before its focused button reaches it. Test both positions.

## B4 fix (round 3)

**Observed** with `Get-Content` — The owner approved the CastleSiege exception on 2026-12-14 (`docs/specs/017-new-sheet/spec.md:243-245,312-314`).
The lead measured up to 191.7 ms for a legal game and 267.9 ms for an illegal last move before this fix.
See “Lead verification” below.

**Inferred** — Both imports spent most of one task on the same 499 moves. I chose option (a) to split that work.
The engine still copies the repetition counts for each position (`src/apps/castlesiege/engine/core.ts:631-637`).

**Observed** with `git diff` and `Get-Content` (003 R10, 017 R19)

- `src/apps/castlesiege/session.ts:46-65,136-162` shares the file checks and move validation with synchronous replay.
  The strict import calls `nextTask()` after every 25 moves and checks for cancellation before it continues.
  The existing helper uses a message channel or a timer (`src/apps/castlesiege/bot.ts:58-72`).
- `src/apps/castlesiege/main.ts:931-964,1024,1136` uses the same import for Open and startup.
  Only a complete, current replay replaces the game. An invalid file keeps the game or starts a new one at startup.
  A second Open, confirmation of New Game or shutdown cancels the previous import (`src/apps/castlesiege/main.ts:904,933,1114`).
- `src/apps/castlesiege/main.ts:733-740` trims the saved positions on Undo. This removes the other full replay after a long import.
- `tests/unit/castlesiege/open.test.ts:14-44` checks that a task completes during import and compares all 501 positions with `replay()`.
  Both paths must report `move 500 is not legal (NOT_YOUR_PIECE)` for the bad file.
  Lines 46–105 interrupt startup with Open, New Game or Close. They check for partial moves, stale results and alerts.

**Derived** — The legal game yields 20 times, including before the 500 rows render. The illegal game yields 19 times before the error.

**Observed** in PowerShell at the repo root. Both npm launchers used `$env:npm_config_offline = 'true'`.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet` at `110d3f2`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git grep`, `git diff`, `git ls-files --eol` | Inspected the spec, callers, fixtures, tests, local types and diff. The SDK lookup found `src/sdk/os.d.ts` after `src/sdk/os.ts` failed. |
| `Get-ChildItem` for `node_modules/@vitest/expect/dist` and `Get-Content` for `.gitattributes` | Exit 1. Both paths were absent. The search under `node_modules/vitest` found `toHaveResolved` and its implementation, exit 0. |
| `node node_modules/prettier/bin/prettier.cjs --write src/apps/castlesiege/main.ts src/apps/castlesiege/session.ts tests/unit/castlesiege/open.test.ts` | Exit 0 twice. All three files were unchanged on the second run. |
| `npm run lint` | Exit 1. PowerShell rejected the unsigned `C:\Program Files\nodejs\npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `git diff --exit-code -- src/apps/castlesiege/engine tests/e2e/castlesiege-sheet-perf.spec.ts` | Exit 0. No differences. |
| `git diff --check` | Exit 0. No whitespace errors. |

**Unverified** — The lead runs Vitest and Playwright. I did not start esbuild in this round.
The Chromium trace at `tests/e2e/castlesiege-sheet-perf.spec.ts:494-549` still checks both files at 4× CPU slowdown.
The limit stays at 200 ms per task. The target is under 120 ms for each file.

Deviations: None. The owner approved only B4 for the live code.

Worked around: None. I used the Windows npm launcher in the same sandbox.

Hindsight: Undo already has every position it needs. Keeping the initial position means the history has one more entry than the move list.

## Lead verification, round 3 (Claude, 2026-12-14)

**observed** unless marked. Base `110d3f2`, the round 3 changes uncommitted.

1. With the builder's split replay alone, `castlesiege-sheet-perf.spec.ts:494` failed 3 of 3 (legal game 95 to
   259 ms; illegal last move 620 to 2,171 ms).
2. A CPU profile of the illegal import (`Profiler.start` in a temporary copy of the test) showed the long tasks are
   mostly Playwright's own injected script: `getCSSContent` 155 ms, `getComputedStyle` 98 ms,
   `getElementComputedStyle` 64 ms, `toAriaNode` 57 ms (self time). The test polled `toBeVisible()` with `hasText`
   inside the timing window; at ×4 CPU each poll walks the whole page. The split replay makes the wait longer, so
   more polls fall in the window. The trace showed them as "Receive mojo message" tasks with no page function call.
3. **Lead change** (`tests/e2e/castlesiege-sheet-perf.spec.ts`): inside the window the test waits with
   `page.waitForFunction` (`polling: "raf"`, a `querySelectorAll` count or a text check); the same Playwright
   assertions run after the end mark. The 200 ms limit, the 500 moves and the error text check are unchanged.
4. With the test change and the original live code (round 3 reverted for the run): legal game 187.8 to 205.0 ms
   (fails 1 of 5), illegal 141.1 to 144.3 ms. With the test change and round 3: legal 68.8 to 86.8 ms, illegal 45.8
   to 52.5 ms (5 of 5). So both changes are needed (derived).
5. Review of round 3: the replay yields every 25 moves through `nextTask` (`session.ts`); Open, New Game and Close
   abort an earlier import (`loadCtl`, `main.ts`). Undo trims the kept positions instead of a full replay (outside
   the brief; accepted: the positions are immutable and stay in step with the moves, `main.ts:626`, and a full replay
   of a long game would be the same long task).

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Unit, all | `npx vitest run` | 67 files, 1,020 passed, 1 skipped (with `open.test.ts`) |
| Perf file | `npx playwright test tests/e2e/castlesiege-sheet-perf.spec.ts --workers=1 --repeat-each=3` | 24 passed, 30 skipped (other browsers). Import: legal 65.0 to 71.3 ms, illegal 45.9 to 46.7 ms |

Still to run after this commit: the full `npm run e2e`, `npm run site:e2e:all`, and R19.a with the CastleSiege
exception.

## Handoff

- **Branch and head** — Round 3 started on `spec-017-sheet` at `110d3f2`. No commit, push or deploy in this round.
- **Observed** — B4 has code and five unit cases. Lint and TypeScript passed. The lead's results below cover round 2.
- **Round 3 files** — `src/apps/castlesiege/main.ts`, `src/apps/castlesiege/session.ts`, `tests/unit/castlesiege/open.test.ts` and `docs/specs/017-new-sheet/build-T11-fixes2.md`.
- **Round 2 files** — `scripts/check-no-email.ts`, `scripts/measure-phone.ts`, `scripts/measure.ts`, `site/build-page.ts`, `site/checks.ts`, `site/src/camera.ts`, `site/src/expand.ts`, `site/src/main.ts`, `site/src/windows.ts`, `tests/e2e/compact-sheet.spec.ts`, `tests/site-e2e/camera.spec.ts`, `tests/site-e2e/expand.spec.ts`, `tests/site-e2e/minimap.spec.ts`, `tests/unit/castlesiege/ai/alphabeta.test.ts`, `tests/unit/check-no-email.test.ts`, `tests/unit/demo-contrast.test.ts`, `tests/unit/site/build-page.test.ts`, `tests/unit/site/camera.test.ts`, `tests/unit/site/checks.test.ts`, `tests/unit/site/measure.test.ts` and `docs/specs/017-new-sheet/build-T11-fixes2.md`.
- **Unverified** — Claude reviews B4 and runs Vitest. Repeat the unchanged Chromium trace three times. Record the longest task for each file in each run.
- **Remaining checks** — Run the full `npm run e2e`, `npm run site:e2e:all` and `node scripts/measure-phone.ts --dry`. Compare the builds under R19.a with the B4 exception. Check J1 at both desktop sizes.

## Lead verification (Claude, 2026-12-14)

Run on the owner's PC (Windows 11) on `spec-017-sheet` at `d92aaea` with the round 2 changes uncommitted.
**observed** unless marked.

**Lead change:** `tests/unit/castlesiege/ai/alphabeta.test.ts`. The builder raised the timeout of one test (15 s).
Alone, a second test in the file also failed ("returns only legal actions across a played-out game", 5,534 ms), and
per-test times in the file were 0 to 9,649 ms (`--reporter=verbose`). The fix is one file-level
`vi.setConfig({ testTimeout: 20_000 })` after the imports; the builder's per-test change is reverted. No assertion
changed.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Unit, all | `npx vitest run` | 66 files passed, 1,015 tests passed, 1 skipped. The three old failing files pass (R19) |
| Build and size | `DPOS_EMAIL=tests/fixtures/sheet-content/email.json npm run site:build` | Pass. Initial JS and CSS 11,326 bytes gzip (limit 27 KiB) |
| Site e2e | `npm run site:e2e` | 232 passed, 77 skipped, 0 failed. Go/no-go 3: LCP 1,048 ms, CLS 0, project press 56 ms |
| B5, B6 (live e2e) | `npx playwright test tests/e2e/compact-sheet.spec.ts:584 :664 --workers=1 --repeat-each=3` | 6 passed |
| R19.a | `npm run build` in two clean detached worktrees (`main`, and `git stash create` of this state), `node_modules` linked, `sha256sum` of `dist/` | Identical: 45 files, the same SHA-256 each |

**B4 measured** (the test's assertion replaced by a log, then reverted; `--project=chromium --repeat-each=3`):
legal 500-move game 187.9, 191.7, 190.6 ms; illegal last move 143.7, 249.4, 267.9 ms (limit 200 ms). The replay of
the moves in one task is the cost (inferred: both paths replay the same moves; the legal one is just under the
limit). The owner chose on 2026-12-14 to fix the live code ("Fix the live code now"); round 3 does it.

Not run yet: `npm run site:e2e:all`, the full `npm run e2e`, and `node scripts/measure-phone.ts --dry`. They run
after round 3.

Review notes: J1 is in `startView` (`site/src/camera.ts`); the phone path is the same as before. `resize()` now reads
the control boxes with `getBoundingClientRect` on resize only (R6 allows reads on resize; R7.a counts reads during
moves only, and it passes). The Home button reveals only on keyboard activation (`e.detail === 0`).
