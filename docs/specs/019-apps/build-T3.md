# 019 T3 build report

| Provenance | Value |
| --- | --- |
| Builder | Codex, GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `32be43c` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, ESLint, Prettier and offline Chromium probes passed. The changes are uncommitted.
**Unverified** — T3 stays unchecked until the lead runs the build and suites (`tasks.md:3–12,25–28`).

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff`. Product paths start at `site/`.
The last column gives lines in `tests/site-e2e/apps-input.spec.ts`. Each port names its earlier test.

| Rule | Change | Cases written |
| --- | --- | --- |
| R8 | `apps/host/input.ts:7–42,81–111` tracks pointers and cancels browser zoom. `src/live.ts:50–75,111–159` checks the current frame, raises it and maps the pointer to `zoomAt`. `src/main.ts:211–219` and `src/site.css:145–149` block competing gestures. | 113–353. Drag, scroll, both modifiers, WebKit gestures, two contacts, cancel, blur, hidden tab and removal. |
| R9 | `src/apps.ts:53–96,114–143`, `src/live.ts:78–108,163–180` and `src/site.css:493–509` give the still one Start action. Done covers the current frame. Close or failure ends activation. | 355–470. Tap outside the label, pan 100 px, resume, Esc, Close and switch apps. |
| R10 | Expand keeps the frame in place. The existing fit rule at `apps/host/page.ts:82–86` handles narrow views. | 472–568. One load, retained text, control widths, rotation, Restore and Start while expanded. |
| R11 | `apps/host/input.ts:44–79` and `apps/host/page.ts:114,159–163` give the app first use of Esc. `src/live.ts:17–38,139–144,182–196` and `src/expand.ts:131–156` handle exit. The sheet listens only in its own document. | 542–715. Both Tab directions, arrows, Home, Find, Save As and three Escapes in the routed app. |

**Observed** — `site/src/messages.ts:1–38` adds press, release, leave and zoom. `tests/unit/site/messages.test.ts:25–48` checks valid and malformed messages.

### Existing cases

- **Observed** — `tests/site-e2e/touch.spec.ts:59–62` changes only the fixture. It posts leave for Esc under R11. R13.b keeps its cover assertion.
- **Observed** — `tests/site-e2e/expand.spec.ts` has no changes.
- **Observed** — `tests/site-e2e/apps-frame.spec.ts:7–8,55–79` checks the new phone label. R3.a still checks that a desktop click outside Start does nothing. R9.a now tests that tap on phones.

## Commands and results

**Observed** — I used `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json`.

- `git status --short --branch`, `git rev-parse --short HEAD` and `node --version` confirmed a clean start and the base. Git warned about its global ignore file.
- `npx.cmd tsc --noEmit`, `npx.cmd prettier --check` on changed code and `npm.cmd run lint` passed after formatting.
- `git diff --check -- site tests` and `git diff --exit-code -- src scripts` passed.
- `node --input-type=module` drove the local Chromium 156 headless shell through a pipe. Before coding, I checked native Tab in both directions across a same-origin frame. A later probe showed no parent focusin on reverse entry.
- **Observed** in a separate fixture — The zoom anchor stayed within 1 px at 60% and 100%. A second finger left the stroke intact. The next pan moved 100 px. Notes kept its document through Expand, rotation and Restore. The 420 px layout fit 356 px at 360 and 386 px at 390. Three Escapes closed the level menu, dialog and expanded window.

## Deviations and workarounds

**Observed** — The shell needed a single process after a GPU startup failure. The probes used in-memory TypeScript, simplified windows and srcdoc with a test origin adjustment. They did not use a site build.
The phone swipe uses event timestamps because Chromium can suppress a tap after a fling (`tests/site-e2e/apps-input.spec.ts:400–414`).

## Hindsight and handoff

**Derived** — Native Tab handles frame boundaries. Reverse entry still needs to reveal the window.
Both armed Tab directions first focus the app window, as in `src/sheet/host/window.ts:295–305`. Notes exits on Esc alone.

**Unverified** — I did not run esbuild, Vite, Vitest, Playwright or a visual comparison.
The lead runs `npm run lint`, `npm test`, `npm run site:build` and `npm run site:e2e:all`. Check Firefox, WebKit and the pre-input size.
I did not run `npm run e2e`. No live site code changed. Paint's line belongs to T4.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint passes; unit tests: 1,092 passed, 1 skipped. `site:e2e:all`: 1,240 passed, 248 skipped, 6 failed.
- **observed** Firefox (3 cases): Tab into an app stopped on the page body with no visible focus, and the next Tab went
  back to the text and skipped the menu row. Fix in `site/src/live.ts`: when Tab lands on the frame's body, the sheet
  focuses the first control (Shift+Tab: the last). One test then typed while the focus was in Firefox's own toolbar; it
  now comes back with a click.
- **observed** `windows.spec.ts` R9.f (2 cases) measured the Done button while it is hidden. It now measures the visible
  buttons. Before 019 no window had a Done button.
- **observed** `camera.spec.ts` R7.a counted 11 layouts (limit 8). This is noise from before T3: 60 runs of the two layout
  tests gave 3 failures with T3 and 1 failure (13 layouts) without it. The limit did not change.
- **observed** After the fixes: `apps-input`, `windows`, `touch`, `expand`, `keyboard` pass in all browsers, except one such
  layout count. JS and CSS before the first input: at most 23,068 bytes gzip (limit 27 KiB).
