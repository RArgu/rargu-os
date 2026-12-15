# 019 T5 build report

| Provenance | Value |
| --- | --- |
| Builder | Codex, GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `a05eede` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, ESLint, Prettier and offline Chromium probes passed. The changes are uncommitted.
**Unverified** — T5 stays unchecked until the lead runs the build and suites (`tasks.md:3–12,32–34`).

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff --no-index`. App paths start at `site/apps/`.

- `site/app-entries.ts:2` adds Music. `music/page.ts:1–5` gives the desktop editor 552 × 311 px including the menu.
  `ui/widgets.ts:54–164`, `ui/base.css:443–606` and `ui/menu.ts:35–38` supply its controls and context menus.
- `music/main.ts:4,490–503,1050–1053` waits for the separate demo asset. A failed load leaves the error open at Ready.
  A direct New or Open takes precedence. `tests/site-e2e/page.spec.ts:45–49` admits the hashed demo file.
- `host/page.ts:97–106,127–133` combines tab visibility with the sheet message. A frame starts unseen.
  `host/page.css:5–10` pauses CSS. `music/engine.ts:410–426,805–947` keeps play intent and the next row deadline.
  Hiding disconnects the output, suspends the clock and cancels both timers. A late resume must pass the visibility and request checks.
- `tests/site-e2e/music.spec.ts:110–231,610–907` covers R4.a and R6.a. It checks the 250 ms limit, position, Stop,
  hidden starts, delayed and denied resumes, and retry. The tab cases dispatch `visibilitychange` as in `apps-frame.spec.ts:377–389`.

## R2.b. Music controls and expected results

**Observed** — The references are `src/apps/tracker/main.ts:78–209,264–757,954–1297`, `src/apps/tracker/parts.ts:45–473`
and `tests/e2e/quick-tools-music.spec.ts:106–720`. Each port names its old case. Ctrl also accepts Command.
The last column gives lines in `tests/site-e2e/music.spec.ts`. Browser suite results are pending.

| Control and shortcut | Expected result | Test lines |
| --- | --- | --- |
| Quick tools → Music, Play, Stop, Song → Play / Stop, Space | Focus the grid. Show the demo notes and tempo. Play from the selected entry. Stop clears the playing row. | 110–162,760–842,909–963 |
| Play Pattern, Song → Play Pattern, Loop in either place | Repeat one pattern or return to the song loop point. With Loop off, stop at the end. | 258–302,909–963 |
| BPM arrows, value, OK or Enter | Step by one. Accept 40–300. Ignore invalid input. | 303–321 |
| Octave arrows, [ and ], QWERTY, piano, Off or 1 | Change octave, enter and preview notes, or write note off. Advance one row. | 320–372 |
| Grid click, arrows, Home, End, Page Up and Down, Shift with row keys or click | Pick a field, wrap at edges, jump to the ends or by four rows, select one channel. | 331–452 |
| Instrument, volume and effect digits, Backspace | Accept 0–7, hex volume and effects 0, 1, 2, 4, A. Clear only the current field. | 366–385 |
| Edit → Cut, Copy, Paste, Clear, right-click equivalents, Ctrl+X/C/V, Del, Edit → Undo, Ctrl+Z | Copy or move selected cells, clear them and undo an edit. Disable empty Paste and Undo. | 280–295,388–452 |
| Order entry, Move up, Move down, Add, Del, Pattern arrows | Select, reorder, insert or remove an entry. Show the chosen pattern. | 455–516 |
| Right-click order → Insert after, Duplicate, Delete, Set loop point | Insert the current pattern, copy a pattern, remove an entry or move the loop mark. | 455–516 |
| Song → Pattern length, Add pattern, Duplicate pattern, Remove pattern, Set loop point here | Check 16 or 32 rows. Add blank or copied rows, remove the pattern or mark the selected entry. | 455–516 |
| Song → Instruments…, slots 0–7, Name, Duty %, Noise, A/D/S/R, Sweep, Done or Esc | Edit the selected instrument. Keep its values in the side panel and saved song. Return focus to the grid. | 519–587 |
| Help → About Music, OK | Show only About after a menu rebuild. Show version and pid. | 258–306 |
| File → New, Open… or Ctrl+O | Start blank or load a .trk. Keep edits on cancel or error. Accept 8 MiB and refuse one byte more. | 165–231,1001–1072 |
| File → Save or Ctrl+S, Save As…, File name, Enter, Download, Dismiss | Save edited bytes under the current or chosen name. Append .trk to a bare name. Clear the star. Keep a link if blocked. | 1001–1090 |
| File → Export WAV…, Cancel, Enter, Download | Cancel or render once. Refuse over 90 s before the prompt and render. Download nonzero mono 44.1 kHz PCM with 0.5 s extra. | 1093–1266 |
| File → Close, Cancel, Save, Don't save | Close clean work. Both cancellations keep edits. Only Save leaves a link below Start. Restart fresh. Direct Close reloads. | 1268–1365 |

## Commands and results

**Observed** — I used `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json`.

- `git status --short --branch` excluding the private path, `git rev-parse --short HEAD` and `node --version` confirmed a clean start and the base.
  Git warned about the global ignore file. `Get-FileHash` matched the two demo files.
- `npx.cmd tsc --noEmit`, targeted `npx.cmd eslint`, `npm.cmd run lint` and `npx.cmd prettier --check site/apps/music/index.html` passed.
  `git diff --check -- site tests` and `git diff --exit-code -- src scripts` passed.
- `node --input-type=module` drove Chromium 153 through a pipe. The controls fit at 360, 390, 761 and 1280 px.
  At 360 px, the piano and envelope sliders worked. Play went from 02 to 01. Play Pattern repeated 02.
- A held demo kept Play disabled. A broken demo showed its error and New worked. Hidden Play created no context.
  In the frame probe, suspension took 1 ms at row 3. No frame or interval remained. Playback continued at row 4.
  The edited .trk matched. The demo WAV had 2,060,144 bytes and the 90 s WAV had 7,982,144. Both had nonzero samples. Music refused 96 s.

## Deviations and workarounds

**Observed** — The probes used in-memory TypeScript, local assets, simulated file picks and a test frame with an adjusted message origin.
The headless shell exited with 3221226505 on file and WAV checks. They passed with `--single-process --js-flags=--jitless`.

## Hindsight and handoff

**Derived** — T6 can import `../music/engine` lazily. Use one `SongPlayer` per page, `loadSong(url, signal)`, `play`, `wake` on a gesture,
`stop` on cancellation and `dispose` on exit. Without `onPosition`, the player keeps no row queue (`music/engine.ts:805–947`).

**Unverified** — I did not run esbuild, Vite, Vitest, Playwright or a visual comparison.
The lead runs `npm test`, `npm run site:build`, `npm run site:e2e:all` and `npm run e2e`.
Check the actual asset requests, sizes, native downloads and timing in all three browsers.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint and unit tests pass. `site:e2e:all`: 1,510 passed, 248 skipped, 18 failed.
- **observed** 16 of the 18 are WebKit cases that need sound. Playwright's WebKit for Windows has no `AudioContext` and no
  `OfflineAudioContext`. The steps that need sound are now skipped there, with that reason. The other Music steps run.
  **Unverified:** playback, the pause and WAV export in real Safari.
- **observed** One WAV export case (Chromium 360 px) waited 5 s for a render that takes about 4.5 s alone. It now waits up
  to 20 s. One `camera.spec.ts` layout count was 9 (limit 8): the known noise (see build-T3.md).
- **observed** After the changes `music.spec.ts`: 160 passed, 14 skipped. The Music page loads 26.5 kB (limit 45 KiB).
