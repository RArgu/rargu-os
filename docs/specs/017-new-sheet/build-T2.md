# 017 T2 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `40376fe` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript and the direct Node checks passed. The build stopped at esbuild.
Playwright could not find Chromium. `site/public/stills/` is empty. T2 remains open for the lead (`docs/specs/017-new-sheet/tasks.md:5-13,23-28`).

## Changes

**Observed** with `Get-Content` and `Select-String`.

- `scripts/capture-stills.ts:8-21` records the nine home sizes in order from `src/sheet/layout.ts:17-114`.
  The script uses its own folder to find the output folder. It imports no code from `src/` (`spec.md:307-308`).
- `scripts/capture-stills.ts:23-96` presses each `[data-go]` control, waits for the demo, moves the pointer outside the area, clears focus and waits for fonts.
  The links pan the view and start the apps (`src/sheet/main.ts:104-122,384-392`).
- `scripts/capture-stills.ts:98-124` rounds the crop origin to whole pixels and checks both the demo box and the decoded JPEG.
  A fractional top can add one pixel to an element capture. The script keeps the measured width and height.
  It tries quality 80 through 40 in steps of 5 and fails above 61,440 bytes at 40 (R16.b).
- `scripts/capture-stills.ts:126-156` opens `http://localhost:4173` or the local `--url` in Chromium.
  It blocks requests to other origins and checks the sheet transform at 100%. The viewport is 1440 × 900 with device scale factor 1 and light colors.
- `scripts/capture-stills.ts:158-169` holds all nine results in memory before it writes files. It prints the ID, dimensions, quality and byte count for each file.

**Derived** — `w` includes two 2 px side borders (`scripts/sheet-content.ts:441-444`, `src/sheet/sheet.css:87-89,182-195`).
The demo normally measures `w − 4`. Only the capture page removes the side borders (`scripts/capture-stills.ts:155-156`).
The demo gains 4 CSS px without scaling or a window move. Check the fit of each app and the text during visual review.

## Capture choices

**Derived** from the code and tests below. All nine use reduced motion.
It makes each pan instant (`src/sheet/view.ts:513-543`) and stops CSS animations (`src/sheet/sheet.css:695-700`).
The four apps must have `data-host="running"` and a visible menu bar (`src/sheet/host/load.ts:452-467`, `tests/e2e/quick-tools.spec.ts:35-47`).
Only Pentimento needs a demo control. Dimensions are targets in CSS px. **Unverified** — no file sizes or JPEG qualities are available.

| ID | Target | State, wait and reason | Reference |
| --- | --- | --- | --- |
| castlesiege | 620 × 427 | Wait for 63 cells and “Your move (White).” This shows the opening position against the bot. | `tests/e2e/castlesiege-sheet.spec.ts:25-37,73-80`, `content/projects/castlesiege.md:9,18` |
| castlewars | 600 × 314 | Wait for the loading message to hide after all six sprites load. Reduced motion holds the first idle frame. | `src/sheet/demos/castlewars.ts:39-54,149-160`, `content/projects/castlewars.md:17` |
| pentimento | 600 × 404 | Press Run once and wait for `done: 2 layers`. The initial sketch shows only Background. Reduced motion completes the extraction immediately. | `src/sheet/demos/pentimento.ts:85-125`, `content/projects/pentimento.md:23` |
| instacad | 560 × 364 | Wait for `video[poster]` and decode its poster URL. The poster shows the rover and the edit without video playback. | `src/sheet/demos/instacad.ts:93-106,170-173`, `content/projects/instacad.md:17`, `public/sheet/instacad-poster.webp` |
| crawler | 680 × 265 | Wait for row 14 in each of four columns. Reduced motion fills the seeded lists and stops the stream. | `src/sheet/demos/crawler.ts:61-69,104-108`, `src/sheet/demos/crawler-data.ts:14-19,57-59`, `content/projects/focused-web-crawler.md:18` |
| insider | 680 × 320 | Wait for hour 159 of 160, four visible flags and an opaque canvas pixel. The initial HTML already has the labels. Reduced motion draws the complete chart. | `scripts/sheet-content.ts:339-355`, `src/sheet/demos/insider.ts:57-74,112-125,143-151`, `content/projects/polymarket-insider-trading.md:17-19` |
| paint | 434 × 313 | Wait for the visible 320 × 200 canvas. A new document is blank and shows the drawing tools and palette. | `src/apps/paint/main.ts:185-192,293-320,1322-1330`, `tests/e2e/quick-tools-paint.spec.ts:109-123` |
| music | 556 × 311 | Wait for `Music - demo.trk` and an enabled Play button. The app can start before it reads the song. Leave playback stopped. | `tests/e2e/quick-tools-music.spec.ts:43-69,144-174`, `src/apps/tracker/main.ts:962-1013`, `system/home/guest/Music/demo.trk:1-3,88-90` |
| notes | 424 × 327 | Wait for the empty text area. A new note has zero characters. Clear focus to hide the caret and ring. | `tests/e2e/quick-tools-notes.spec.ts:62-77`, `src/apps/writer/main.ts:86-103`, `src/sheet/sheet.css:707-750` |

## Alt text for T3

**Derived** from the states above. **Observed** — `view_image` showed the rover, the agent chat and the 120 mm chassis length in `public/sheet/instacad-poster.webp`.
The file paths below are the targets for R16.

| ID | File | Alt text |
| --- | --- | --- |
| castlesiege | `site/public/stills/castlesiege.jpg` | White moves first on a 7 × 9 board with both sides in their starting positions. |
| castlewars | `site/public/stills/castlewars.jpg` | Six pixel art units stand in two rows beneath the animation controls. |
| pentimento | `site/public/stills/pentimento.jpg` | The sketch shows “SUMMER SALE” on its own text layer above a sunset. |
| instacad | `site/public/stills/instacad.jpg` | The agent chat sits beside a 3D rover with a 120 mm chassis. |
| crawler | `site/public/stills/crawler.jpg` | Four columns compare precision and mark which simulated pages each crawler accepted or rejected. |
| insider | `site/public/stills/insider.jpg` | A chart shows a simulated price spike and lists four wallets that placed large bets just before it. |
| paint | `site/public/stills/paint.jpg` | Drawing tools and color swatches surround a blank white canvas. |
| music | `site/public/stills/music.jpg` | The tracker shows a note grid, a piano keyboard and a tempo of 126 BPM. |
| notes | `site/public/stills/notes.jpg` | An empty yellow note shows line 1, column 1 and zero characters. |

## Commands and results

**Observed** on the owner's PC. `node --version` gave `v24.15.0`. `npm.cmd --version` gave `11.12.1`.
I used the Windows npm launcher with `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'`.

The resume step honors `DPOS_EMAIL` (`scripts/build-resume-html.ts:37-39`).
The production sheet and the leak check select the default file separately (`vite.config.ts:70-82`, `scripts/check-no-email.ts:37-49`).
For build, test and e2e, a process-only `NODE_OPTIONS=--import=data:text/javascript,…` guard refused private folder access through `existsSync`, `readFileSync` and `readdirSync`.
It did not trigger. For e2e I also set `$env:CI='true'` and `$env:E2E_BASE_URL=''` to require a fresh local server.

| Command | Observed result |
| --- | --- |
| `git status --short --branch --untracked-files=all` and `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet` at `40376fe`. Git warned that it could not read the global ignore file. |
| `node node_modules/prettier/bin/prettier.cjs --write scripts/capture-stills.ts` | Exit 0 twice. Only the script was formatted. |
| `npm.cmd run lint` | Exit 0 twice, including the final script. ESLint and Prettier passed. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice, including the final script. |
| `npm.cmd run build` then `if ($LASTEXITCODE -eq 0) { npm.cmd run preview }` | Exit 1. The resume step reported `resume.html: 6752 bytes`. TypeScript passed. Vite failed at config load, so preview did not start. |
| `node scripts/capture-stills.ts` | Exit 1 at `chromium.launch()`, before navigation. The script created the empty output folder. |
| `npm.cmd test` | Exit 1. The resume step reported `resume.html: 6752 bytes`. Vitest stopped before test collection. |
| `npm.cmd run e2e -- castlesiege-sheet.spec.ts castlewars.spec.ts pentimento.spec.ts instacad.spec.ts data-demos.spec.ts quick-tools-paint.spec.ts quick-tools-music.spec.ts quick-tools-notes.spec.ts` | Exit 1. `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `node scripts/capture-stills.ts --url https://example.invalid` | Expected exit 1. `--url must point to a localhost preview` before browser launch. |
| `node --input-type=module` with inline assertions | Exit 0. All nine IDs, widths and heights matched the layout in order. The checks below passed. A second check matched the nine file names and alt texts to the IDs. |
| `git diff --check` and `Get-ChildItem -Force -Name site/public/stills` | Exit 0. No tracked diff errors. No JPEGs. |

**Observed** — The build, Vitest and the e2e server all reported these esbuild errors.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
```

**Observed** — Playwright reported `browserType.launch: Executable doesn't exist at C:\Users\rodri\AppData\Local\ms-playwright\chromium_headless_shell-1243\chrome-headless-shell-win64\chrome-headless-shell.exe`.
**Unverified** — Whether Chromium is absent or the sandbox hides it.
Automatic approval review rejected retries of the build and preview chain, capture, unit tests and e2e with `Rejected("approval request failed")`.
It gave no further reason. I did not install a browser, change the sandbox or copy the repo.

**Observed** — The inline Node checks ran the capture function in memory with a stub page and simulated JPEG lengths.
They checked a fractional crop origin, 61,440 versus 61,441 bytes, quality steps down to 65 and 40, and failure at 40.
They also checked separate errors for incorrect DOM and JPEG dimensions and an empty output folder.
**Unverified** — Browser behavior, JPEG contents, dimensions and sizes. Real Safari, Samsung Internet and 120 Hz remain unverified (`spec.md:358-359`).

Deviations: No JPEGs or measured sizes. The capture page alone removes the two side borders to give the demo the requested width.

Worked around: None of the sandbox restrictions. The Node checks used simulated results only.

Hindsight: The hosted app can report “running” before Music loads the demo song. The file name and Play state confirm that the song is ready.

## Handoff

- **Branch and head** — `spec-017-sheet` at `40376fe` (`git status --short --branch`, `git rev-parse --short HEAD`). No commit or push.
- **Done** — Capture script, nine alt texts and this report. Lint, TypeScript and direct checks passed.
- **Not done** — The build, preview, capture, file measurements, visual review and browser checks remain open. Vitest did not start. T2 stays unchecked.
- **Files touched** — `scripts/capture-stills.ts` and `docs/specs/017-new-sheet/build-T2.md`. The script created empty `site/public/stills/`. The npm commands regenerated ignored `resume.html` with the fixture.
- **Next step** — Claude reviews the diff and runs `npm run build && npm run preview`. In a second shell, run `node scripts/capture-stills.ts`. Inspect each JPEG and record its dimensions, quality and bytes before T3.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T2 changes uncommitted, after the
builder finished. **observed** unless marked.

**Review change.** The builder's script removed the windows' 2 px side borders on today's page to get a width of `w`
(the builder's own "Deviations" line). That changes the demo the still must record (R16: "today's demo"). Today's
window has `border: 2px solid` with `box-sizing: border-box` (`src/sheet/sheet.css:87-89,182-185`), so the demo area
is `w − 4` × `demoH`. The lead removed the style change. The script now expects `w − 4` × `demoH`
(`scripts/capture-stills.ts:9,89-91`). The "Target" column above gives `w`; the real sizes are in the table below.
**derived:** the T3 window has the same border, so the stills fit its demo area at 1:1.

**Browser.** `@playwright/test` 1.63.0 needs Chromium revision 1243, and the PC had only 1248. The first capture
failed with `Executable doesn't exist ... chromium_headless_shell-1243`. With the owner's OK, the lead ran
`npx playwright install chromium` (114.6 MiB, Chrome Headless Shell 153.0.8010.12). This also fixes the browser for
`npm run e2e` and the later `site:e2e` tasks (**inferred**, same Playwright).

| Check | Command | Result |
|---|---|---|
| Today's site | `npm run build`, then `vite preview --port 4173 --strictPort` | Pass, served on port 4173 |
| Capture | `node scripts/capture-stills.ts` | Pass, nine files, all at quality 80 (table below) |
| R16 size | sizes of `site/public/stills/*.jpg` | All at most 61,440 bytes. Largest: `music.jpg` 57,057 |
| Pictures | the lead opened each JPEG | Each shows today's demo in its loaded state, with no pointer, focus ring or spinner. Each alt text above matches its picture |
| Lint | `npm run lint` | Pass |
| New site build | `npm run site:build` | Pass. Email scan passes over the stills. `dist-site/stills/` has the nine files. Initial JS and CSS 486 bytes gzip |
| Unit suite | `npm test` | 15 failed, 975 passed, 1 skipped. The same three old files as in T1 (`alphabeta.test.ts`, `check-no-email.test.ts`, `demo-contrast.test.ts`). No new failure |

| ID | File | Width × height (CSS px, DPR 1) | Quality | Bytes |
|---|---|---|---|---|
| castlesiege | `castlesiege.jpg` | 616 × 427 | 80 | 48,592 |
| castlewars | `castlewars.jpg` | 596 × 314 | 80 | 27,375 |
| pentimento | `pentimento.jpg` | 596 × 404 | 80 | 34,543 |
| instacad | `instacad.jpg` | 556 × 364 | 80 | 33,725 |
| crawler | `crawler.jpg` | 676 × 265 | 80 | 47,562 |
| insider | `insider.jpg` | 676 × 320 | 80 | 21,734 |
| paint | `paint.jpg` | 430 × 313 | 80 | 20,003 |
| music | `music.jpg` | 552 × 311 | 80 | 57,057 |
| notes | `notes.jpg` | 420 × 327 | 80 | 5,556 |

Notes for T3 and the owner:

1. The stills are at device scale factor 1, so they look soft on a 2× screen (the S22+). A 2× picture would not fit
   in 60 KB for most windows (**inferred** from the sizes at 1×). R16 asks for 1×, so no change now.
2. Notes and Paint show empty documents, because today's apps open empty. That is what a visitor sees today.
3. `music.jpg` is 57,057 bytes, 4,383 under the limit. A later capture with more pattern data could go over it; the
   script then lowers the quality.
4. The lead's first preview server stayed on port 4173 after its `npx` wrapper was stopped (PID 68612). The lead
   stopped it after the capture.
