# 017 T11 review fixes, round 1

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `2b965a8` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and direct checks passed.
The sandbox blocked esbuild in Vitest, Vite and the Playwright server.
The commands and results below distinguish the direct checks from the suite runs.

**Unverified** — Vitest and the preview tests did not run. The production gzip total and the S22+ results still need verification.
The lead owns the review and suite runs under `docs/specs/017-new-sheet/tasks.md:5-13`.

## 1. Still presses in the edge zone (Codex 1)

**Observed** with `git diff` — `site/src/gestures.ts:28` shares the 15 px tap limit.
`site/src/windows.ts:41-43,131-151,173-196` records the grab and shows the shadow on press.
Only a displacement of at least 15 CSS px starts window movement and edge scrolling.
The first move includes all 15 px.

**Test** — `tests/site-e2e/windows.spec.ts:8-21,228-267` compares the camera, sheet translation and screen position during and after a 300 ms hold.
It uses CastleSiege at the 390 × 844 touch start and the left edge at 1280 × 800 with a mouse.
A second case checks 14 and 15 px.
The existing held-shadow and edge-speed assertions remain at `tests/site-e2e/windows.spec.ts:141-179,269-310`.

## 2. Keyboard movement and Home (Codex 2)

**Observed** with `git diff` — `site/src/windows.ts:58-90,101,115-125,160` checks the moved box against the free view.
A step inside that view can use the 6 px focus margin without a pan.
Outside it, the same fit as focus restores the margin and avoids the map.

**Test** — `tests/site-e2e/minimap.spec.ts:101-136` reuses the 5,000 sheet px drag.
It focuses InstaCAD's Home button, presses Home and checks focus, visibility and the home coordinates.
`tests/site-e2e/keyboard.spec.ts:129-160` retains its small-step checks for an unchanged camera.

**Derived** — At `tests/site-e2e/panel.spec.ts:135-140`, 32 Alt + Right presses move InstaCAD 768 sheet px.
That takes it outside the original free view on each profile.
The camera assertion now requires a change. I added checks for focus and full visibility.
The mark, destination, final coordinates and current project checks remain.

## 3. Fixed 60 Hz gate (Codex 3)

**Observed** with `Get-Content` — `scripts/measure.ts:1-25` counts each missing refresh against 16.7 ms.
`scripts/measure-phone.ts:48-59,217-221,249` prints the median idle interval and rejects values outside 15.03 to 18.37 ms.

**Test** — `tests/unit/site/measure.test.ts:5-14` expects two misses at 0, 33.4 and 66.8 ms.
It checks both idle limits. A gap with misses at 96.7 and 113.4 ms after the press gives two misses, one late.

## 4. Expand and Restore measurement (Codex 4)

**Observed** with `Get-Content` — `scripts/measure-phone.ts:61-75,135-174,235-269` reads and prints reduced motion and View Transition support before each timed tap.
The recorder counts starts without geometry reads. Completion requires both `ready` and `finished` to fulfill.
It restores the original method after the sample.
`scripts/measure.ts:27-43` rejects absent or incomplete transitions when animation is available.
Reduced motion and missing support give separate `instant` results and totals.
The popover state and timing checks still apply.

**Test** — `tests/unit/site/measure.test.ts:16-30` covers missing, incomplete and complete transitions and both instant cases.
The isolated Chromium check below also exercised the recorder.

## 5. Second contact inside an app (Codex 5)

**Observed** with `git diff` — `site/src/gestures.ts:69-99` checks `inApp(e)` before a contact can join a drag or pinch.
A first press still raises the window.

**Test** — `tests/site-e2e/touch.spec.ts:147-175` activates the Castle Wars canvas, pans on paper and moves a second finger on the canvas.
It checks both canvas events and unchanged zoom. The existing helper waits a frame per event and 200 ms before release at lines 23-39.

## 6. Preview routing (Codex 7)

**Observed** with `git diff` — `site/vite.config.ts:6-8` selects `appType: "mpa"` for the 017 preview.

**Test** — `tests/site-e2e/page.spec.ts:34-44` checks an HTML navigation to `/resume` for 404 and `/` for 200 and an active sheet.
A separate page isolates the expected 404 from the console check in `tests/e2e/helpers.ts:3-15`.

## 7. Rejected output (Codex 8)

**Observed** with `git diff` — `site/checks.ts:94-111` runs both checks against the root's `dist-site/`.
On failure it removes that directory before it throws the original error again.

**Test** — `tests/unit/site/checks.test.ts:15-45,72-74,77-91` uses a temporary root.
It checks deletion for all four fixture address forms and an oversized pair of chunks.
A successful check keeps the index.

## 8. Rotation while expanded (Lead 1)

**Observed** with `git diff` — `site/src/main.ts:134-145` applies the new start camera on resize whenever `atStart` is true.
The expanded window stays in the top layer.

**Test** — `tests/site-e2e/expand.spec.ts:469-486` expands at 390 × 844, rotates to 844 × 390 and presses Escape.
It compares the camera with a fresh landscape load.
The no-resize Restore tests remain at `tests/site-e2e/expand.spec.ts:363-432`.

## 9. Email helpers (Lead 2)

**Observed** with `git grep` and `git diff` — `site/src/email.ts:1-11` no longer exports `mailtoHref` or replaces the Email label.
I found no caller of that export. The 017 builder writes a plain marker at `site/build-page.ts:225-228`.
The separate resume builder and live module still use `show` at `scripts/build-resume-html.ts:42,70` and `src/sheet/email.ts:23`.
Those files did not change.

**Test** — `tests/unit/site/build-page.test.ts:58-66` adds the old marker to a fixture link.
It verifies the label stays Email and the fixture mail link works.
`tests/site-e2e/page.spec.ts:189-201` still checks the generated link.

## Commands and results

**Observed** in PowerShell at the repo root. `node --version` gave `v24.15.0`. `npm.cmd --version` gave `11.12.1`.
I used the Windows command launchers with these settings.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet` at `2b965a8`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git grep`, `git diff`, `git diff --stat` | Read the instructions, reports, review findings, source, references, tests and diff. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/email.ts site/src/gestures.ts site/src/main.ts site/src/windows.ts site/checks.ts site/vite.config.ts scripts/measure-phone.ts scripts/measure.ts tests/site-e2e/expand.spec.ts tests/site-e2e/minimap.spec.ts tests/site-e2e/page.spec.ts tests/site-e2e/panel.spec.ts tests/site-e2e/touch.spec.ts tests/site-e2e/windows.spec.ts tests/unit/site/build-page.test.ts tests/unit/site/checks.test.ts tests/unit/site/measure.test.ts` | Exit 0 twice. The second pass changed no files. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier printed `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `npx.cmd vitest run tests/unit/site` | Exit 1 before and after the changes. Vitest failed to load the root config. No tests ran. |
| `npm.cmd run site:build` | Exit 1. Fixture page generation and TypeScript passed. Vite failed to load the site config. The production email and size checks did not run. |
| `npm.cmd run site:e2e` | Exit 1. The fresh build stopped at the same config error. Playwright printed `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `npm.cmd run site:e2e -- --list` (piped to `Select-Object -Last 2`) | Exit 0 twice. `Total: 289 tests in 11 files` before project skips. Discovery only. |
| `git diff --check`, `git check-ignore -- site/index.html` | Exit 0. No whitespace errors. The fixture page is ignored. |

**Observed** — esbuild reported the following errors. Vitest named the root config. Vite and the Playwright server named the site config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Automatic approval review rejected the Vitest, build and site e2e retries with `Rejected("approval request failed")`.
It gave no further reason.

### Direct checks

**Observed** — I ran inline assertions with `node --input-type=module`.
These checks used the source and fixture data. They did not run the built site.

- The jsdom checks exited 1 before the fixes and 0 afterward. The final extended run passed 19 checks.
  They used simulated capture, frames and view sizes. They covered both holds, 14 and 15 px moves, a 420 px edge scroll, and keyboard visibility.
  They also checked the two contact types, the preview config and the Email label.
  The 5,000 px drag and 32 moves passed at 390 × 844, 360 × 640, 761 × 700 and 1280 × 800.
- The timing, resize and temporary output checks exited 1 before and 0 after.
  The original calculation gave zero misses at 33.4 ms. The new one gave two.
  The old action check accepted a missing transition. The new check rejected it.
  The isolated resize function returned the landscape start and preserved a moved camera.
  The cleanup checks removed a fixture leak and a 39,639-byte gzip sample. They kept a valid 0-byte code sample.
  The idle boundary checks also exited 0.
- An offline blank Chromium page exercised the recorder, exit 0. Idle was 16.70 ms.
  Each simulated direction gave one start and one completion. A missing call gave 0 and 0. A skipped capture gave 1 and 0.
  Both instant cases gave 0 and 0. The recorder restored the original method.
  The counters saw zero calls to `getBoundingClientRect` and `getClientRects`.
  An intercepted empty 404 also returned status 404. The actual preview route remains **Unverified**.
  Node warned that `stripTypeScriptTypes` is experimental.
- `node:zlib` with `git show HEAD:<path>` measured the separate source files under `site/src/` after newline normalization, exit 0.
  The sum rose from 19,429 to 19,586 bytes gzip. **Unverified** — Go/no-go 2 allows at most 27,648 bytes gzip for the built assets.
- The report check used `marked` and Node assertions, exit 0. It checked nine sections, two tables, cited ranges, the handoff, all 18 paths and whitespace.

Deviations: None from the nine dispositions. The suite results remain open for the lead.

Worked around: None. I used no substitute server, sandbox change or repo copy.

Hindsight: A successful `finished` promise can follow a skipped capture. Checking `ready` catches that case.

## Handoff

- **Branch and head** — `spec-017-sheet` at `2b965a8`. No commit, push or deploy.
- **Done** — Nine round 1 fixes, regression tests and this report. Lint, TypeScript, test discovery and direct checks passed.
- **Not done** — Lead review, Vitest, the production build, Go/no-go 2, preview e2e, the preview dry run and device verification.
- **Files touched** — `site/src/email.ts`, `site/src/gestures.ts`, `site/src/main.ts`, `site/src/windows.ts`, `site/checks.ts`, `site/vite.config.ts`, `scripts/measure-phone.ts`, `scripts/measure.ts`, `tests/site-e2e/expand.spec.ts`, `tests/site-e2e/minimap.spec.ts`, `tests/site-e2e/page.spec.ts`, `tests/site-e2e/panel.spec.ts`, `tests/site-e2e/touch.spec.ts`, `tests/site-e2e/windows.spec.ts`, `tests/unit/site/build-page.test.ts`, `tests/unit/site/checks.test.ts`, `tests/unit/site/measure.test.ts` and `docs/specs/017-new-sheet/build-T11-fixes.md`. The build regenerated ignored `site/index.html` with the fixture.
- **Next step** — Claude reviews the diff and runs the site unit tests, fixture build and site e2e suite. Record the production gzip total. Run `node scripts/measure-phone.ts --dry` against the preview before the owner connects the S22+.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the fixes uncommitted. **observed** unless
marked.

**Lead changes:**

1. **Item 1, window drag.** The builder's fix made a held window ignore the pointer until it had moved 15 px, then
   catch up by 15 px at once, also with a mouse. R9.a asks that "the grab point stays under the pointer", so a small
   mouse drag must move the window. Change in `site/src/windows.ts`: the window follows the pointer from the press,
   as before; only the edge scroll waits until the press has moved 15 px (`held.moved`). A still press still moves
   neither the camera nor the window. The builder's test "a bar drag starts at 15 px" asserted the removed
   behavior; it is replaced by "a small mouse drag keeps the grab point under the pointer" (5 px drag, 5 px move,
   camera unchanged) in `tests/site-e2e/windows.spec.ts`.
2. **Item 2 test.** `tests/site-e2e/minimap.spec.ts` "Home keeps the focused control in view" failed at 761 px with
   an in-view ratio of 0.9999983, before Home was pressed: the camera fit leaves an edge a fraction of a pixel past
   the view (floating point). The three checks now use `ratio: 0.99`.
3. **Item 6 test.** In Firefox, `page.goto("/resume")` never finished loading the empty 404 page and timed out. The
   test now asks for `/resume` with `Accept: text/html` through `page.request`, as a navigation does.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 30 tests in 6 files (with `measure.test.ts`) |
| Full unit suite | `npx vitest run` | The same three old files fail as on `main` (build-T10.md). No new failure |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 11,030 bytes gzip |
| e2e, builder's code | `npm run site:e2e` | 217 passed, 3 failed (the two tests in lead changes 1 and 2) |
| e2e, after the lead changes | `npm run site:e2e` | 221 passed, 68 skipped. Go/no-go 3: LCP 1,044 ms, CLS 0, project press 56 ms |
| All browsers | `npm run site:e2e:all` | 318 passed, 114 skipped, 1 failed: WebKit `windows.spec.ts:268` (R9.c, 420 px of edge scroll in 1 s). Alone with `--repeat-each=3`: 3 passed. A timing test under load (inferred); it passed in every earlier all-browser run |
| `/resume` and `/` | `curl -H "Accept: text/html"` on `site:preview` | 404 and 200 |
| Phone script, dry | `node scripts/measure-phone.ts --dry` | 21/21 runs passed; every Expand and Restore "animated" with reduced motion off and View Transitions on; idle interval 16.7 ms |

Review of the rest: the second contact now goes through `inApp` (`site/src/gestures.ts`); a keyboard move reveals
the window only when it leaves the free view (`site/src/windows.ts`, `reveal(win, "move")`); `resize()` follows the
start view also while expanded (`site/src/main.ts`); `checkBuild` deletes `dist-site/` when a check fails
(`site/checks.ts`); `appType: "mpa"` (`site/vite.config.ts`); `misses()` and the 60 Hz and transition checks are in
`scripts/measure.ts` with unit tests; the unused email helpers are gone (`site/src/email.ts`).
