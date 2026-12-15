# 019 T4 build report

| Provenance | Value |
| --- | --- |
| Builder | Codex, GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `c028e51` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, ESLint and Prettier passed. The changes are uncommitted.
**Unverified** — T4 stays unchecked until the lead runs the build and suites (`tasks.md:3–12,29–31`).

## Changes and tests

**Observed** with `Get-Content` and `git diff --no-index`. Paths below start at `site/`.

- `app-entries.ts:2` adds `/apps/paint/`. `apps/paint/page.ts:1–5` starts Paint in 430 × 313 px. The menu uses 27 px, leaving 430 × 286 for the client (`src/layout.ts:75–85`).
- `apps/paint/main.ts:130–309,788–869` keeps the desktop controls. Pan divides the change in the touch midpoint by the page scale. It keeps fractional scroll. The iframe handles sheet zoom.
- `apps/paint/main.ts:875–1039,1114–1134` uses the host picker, native New Picture dialog and Close save flag. Only Save at Close leaves a file on the sheet.
- `apps/ui/widgets.ts:36–52` and `apps/ui/base.css:71–75,151–213,419–427` add radio buttons, their focus ring and the filled square. All eight icons and menu helpers already existed.
- `apps/host/menubar.ts:6–24` handles shortcuts at the document when focus lands on the body. `apps/host/page.ts:33` supplies the abort signal.

## R2.b. Paint controls and expected results

**Observed** — The reference is `src/apps/paint/main.ts:96–384,461–685,707–1035,1051–1316`.
The last column gives lines in `tests/site-e2e/paint.spec.ts`. Each port names its old case. Ctrl also accepts Command.

| Control and shortcut | Expected result | Test lines |
| --- | --- | --- |
| Picture, toolbar and status | Start white at 320 × 200, 1x, Pencil. Show eight icons, size, zoom and pointer coordinates. | 66–126,280–356 |
| File → New… | Ask before discarding work. Focus the current size. Block clicks behind the dialog. | 219–278 |
| 160 × 100, 320 × 200, 640 × 400, OK or Enter | Make a blank picture and remember the accepted size. Cancel, × and Esc leave it alone and return focus. | 219–278,1056–1075 |
| File → Open… · Ctrl+O | Offer PNG. Accept 800 × 800. Reject 801 × 800 and invalid bytes. OK leaves the picture and name intact. Canceling the picker keeps edits. | 609–697 |
| File → Save · Ctrl+S | Ask once. Add .png to a bare name. Download current pixels under the saved or opened name. Clear the star. | 502–559,619–638 |
| File → Save As… · File name, Enter, Cancel | Offer untitled.png or the current name. Rename on success. Cancel keeps the picture. | 491–537,878–916 |
| File → Export to Downloads | Download the current PNG without changing its name or dirty state. | 502–559 |
| Download, Enter, Dismiss download | Get the saved bytes after a blocked click. Dismiss removes the link. | 561–607,918–964 |
| File → Close | Close clean work at once. Return to the still and focus Start. Restart fresh. Direct Close reloads. | 700–722,870–964 |
| Save, Don't save, Cancel | Save first, discard or keep editing. A canceled name stops Close. Only a successful Close save leaves a link until Start. | 660–697,878–964 |
| Edit → Undo · Ctrl+Z, Redo · Ctrl+Y | Restore the prior or next picture. | 413–456,816–868 |
| Select, Edit → Select All · Ctrl+A, Clear Selection · Del | Mark and move a region. Select the whole picture. Clear to the background. | 413–456 |
| View → Zoom 1x, 2x, 4x, Zoom In · Ctrl+Plus, Zoom Out · Ctrl+Minus | Set the checked zoom or step once. Disable steps past the ends. | 151–216 |
| View → Pixel Grid | Toggle only at 4x. Hide at smaller zooms and remember the choice. | 151–216 |
| Help → About Paint, OK | Show only About after a menu rebuild. Show version and pid. Return focus to Help. | 129–216 |
| Color 0–15, right-click, Swap | Set foreground or background. Exchange the pair. | 280–356 |
| Pencil, Eraser, Picker, brushes 1, 2, 4 px | Draw, erase or sample. Right-click uses the other color. Stamp the chosen width. | 280–356,502–514 |
| Rect, Ellipse, Outline shapes, Filled shapes, Fill | Draw a border or solid shape. Repeat the tool to switch modes. Fill stops at the border. | 357–411 |
| Line, canvas drag | Replace the preview with a straight line. A 40 px drag raises Paint and draws 41 pixels including both ends. Camera and window stay still. | 413–434,816–868 |
| Two fingers | Move 40 ± 2 screen px at sheet zoom 0.6 and 1 and on a narrow page. Keep the pixels and camera. | 966–1087 |

## Commands and results

**Observed** — I set `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json`.

- `git status --short --branch` excluding the private path, `git rev-parse --short HEAD` and `node --version` confirmed a clean start and the base. Git warned about its global ignore file.
- `npx.cmd tsc --noEmit`, targeted `npx.cmd eslint`, `npx.cmd prettier --check` and `npm.cmd run lint` passed. `git diff --check -- site tests` and `git diff --exit-code -- src scripts` passed.
- `node --input-type=module` compared the eight PNGs by value. All retained code in `site/apps/paint/raster.ts:1–306` matches the original. Only the phone helper disappeared. No unit cases changed (`tests/unit/paint.test.ts:317–325`).
- Offline Chromium 156 probes through a pipe measured 40.2 and 40 px of travel at 60% and 100%. The pixels stayed intact. The 40 px stroke, both Close cancellations and saved bytes passed separately. The client fit 300 and 302 px tall frames. I also checked widths 360, 390, 761 and 1280.

## Deviations and workarounds

**Observed** — The probes used in-memory TypeScript, inline assets and a scaled srcdoc frame with an adjusted message origin. Some combined mouse probes ended with shell exit 3221226505. Separate probes passed. Chromium 153 passed the mouse, selection, undo, dirty Open and four PNG checks. Chromium 156 repeated these with synthetic pointers and fixture files.

**Observed** — The pan tests use native touch on Chromium phones. Other projects dispatch touch pointer events and stub capture for synthetic IDs (`tests/site-e2e/paint.spec.ts:979–1054`).

## Hindsight and handoff

**Observed** — As before, a pan can leave the star and Close question. The second finger reverses the first mark but keeps the dirty flag (`src/apps/paint/main.ts:461–467,900–914`). I kept that behavior.

**Derived** — The app pages can share host chunks. `tests/site-e2e/requests.spec.ts:18–30` reads the files linked by each page. `tests/site-e2e/apps-input.spec.ts:33–34` no longer injects Paint registration.

**Unverified** — I did not run esbuild, Vitest, Vite, Playwright or a visual comparison.
The lead runs `npm run lint`, `npm test`, `npm run site:build` and `npm run site:e2e:all`. Check the shared assets, file activation, download bytes and all three browsers. I did not run `npm run e2e`. No live code changed.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint and unit tests pass. `site:e2e:all`: 1,349 passed, 248 skipped, 5 failed, all in the new Paint tests.
- **observed** Three phone cases: the helper counted arrow presses, but the resting pointer can mark another menu item
  first. It now presses until the item is marked. One Save As timeout (Chromium 1280) passes 12 of 12 alone.
- **observed** One WebKit case: the saved pixel data is exact (decoded outside the browser), but WebKit adds a color
  profile, and its own decoder then reads 0 as 1. The test accepts this one rounding. No product code changed.
- **observed** After the fixes, `paint.spec.ts` passes in all browsers (108 cases).
