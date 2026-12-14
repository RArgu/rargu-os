# 017 T3 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `8c8f6f7` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, page generation and direct Node checks passed.
The sandbox stopped esbuild before Vite built the site, Vitest collected tests or Playwright started the preview.

**Unverified** — The production gzip total, output files, browser tests and visual match remain open.
T3 awaits the lead's review and verification (`docs/specs/017-new-sheet/tasks.md:5-13,29-34`).

## Changes

**Observed** with `Get-Content`, `git diff` and the direct checks below.

| Requirement | Files and behavior |
| --- | --- |
| R3, R16, R17 | `site/src/layout.ts:1-108` gives all nine windows in order. The positions, sizes, labels and bars match `src/sheet/layout.ts:17-114`. The alt text matches `docs/specs/017-new-sheet/build-T2.md:59-67`. |
| R2, R11 | `site/build-page.ts:18-22,69-72,110-139` uses the layout for project order. It maps two file names, validates the panel links and embeds the three existing PNG icons. This avoids extra requests and a `sheet/` output folder. |
| R3, R9, R11 | `site/page.html:3-35` keeps the T1 head and adds the panel, phone button, viewport, world and title block. `site/build-page.ts:141-195` writes the named regions, bars, home buttons, project details, footers and stills. |
| R4, R15 | `site/build-page.ts:197-215` checks chip contrast with the site's inks and fills both slots. `site/src/email.ts:1-18` joins the two parts. `site/src/main.ts:1-5` enables the sheet after Email setup. |
| R3, R11, R16 | `site/src/site.css:1-85,114-185` sets six relative font URLs, both themes, the grid, the column and the sheet layout. Lines 186-323 style the windows. Lines 325-533 style the panel and fold it at 760 px only after startup. |
| Acceptance | `playwright.site.config.ts:4-35` builds with the fixture and starts a fresh preview on port 4174. `package.json:19-20` selects four Chromium projects or all six projects. |
| Tests | `tests/site-e2e/page.spec.ts:16-110` checks R1.c, R3.a and R16.b. Lines 112-180 check DOM order, region names, the head and runtime Email for R3.b, R17.b and R4.b. |

**Observed** — The desktop panel uses 150 px (`site/src/site.css:325-331`).
Assumption 7 cites the 280 px base rule (`docs/specs/017-new-sheet/spec.md:55-58`, `src/sheet/sheet.css:418`).
Today's desktop query overrides it with 150 px (`src/sheet/sheet.css:640-645`). I followed the active rule for R11.

**Derived** — The crawler footer says “58 pages” for the T2 still.
A `node -e` count with seed 7 reached 14, 15, 14 and 15 pages when all four lists first filled.
See `src/sheet/demos/crawler-data.ts:57-59,81-108` and `src/sheet/demos/crawler.ts:57-69`.

## Intentional visual differences

**Derived** from the code above and `docs/specs/017-new-sheet/spec.md:78,83-86,89,91`.

- R3 gives visitors a scrolling column until startup succeeds. The phone panel stays open without JavaScript.
- R8 puts the grid on the viewport. The old sheet border is gone. The title block keeps its old inset.
- R16 uses the T2 stills in both themes. The full demo width is the window width minus two 2 px borders.
- T3 shows the grip, bar text and ⌂. The camera, window controls, minimap, panel actions, touch rules and Expand belong to T4–T8.
  Until T4, the world has no camera transform. On small screens, most windows start outside the clipped view.

## Commands and results

**Observed** — `node --version` gave `v24.15.0`. `npm.cmd --version` gave `11.12.1`.
I used `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` unless stated below.

| Command | Observed result |
| --- | --- |
| `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `8c8f6f7`. Git warned that it could not read the global ignore file. |
| `node --input-type=module -e` with a jsdom assertion before the page change | Expected exit 1. T1 had 0 regions. The assertion expected 9. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/page.html site/src/main.ts site/src/layout.ts site/src/email.ts site/src/site.css playwright.site.config.ts tests/site-e2e/page.spec.ts` | Exit 0. The default width split the description tag. |
| `node node_modules/prettier/bin/prettier.cjs --write --print-width 100 site/page.html` | Exit 0. Restored the one-line head tags that `scripts/site-identity.ts:30-35` expects. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/page.spec.ts` | Exit 0 after the last reading-order change. |
| `npm.cmd run lint` | Exit 0 twice. ESLint and Prettier passed. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. |
| `node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution bundler playwright.site.config.ts` | Exit 0. The root config is outside the include list in `tsconfig.json:18`. |
| `npm.cmd run site:page` with the fixture | Exit 0 twice. The second page had the correct title, description, canonical URL and four Open Graph tags. |
| `$env:DPOS_EMAIL=$null` then `npm.cmd run site:page` with the privacy guard below | Exit 0. The guard reported the private path as missing. A `node -e` assertion confirmed the page had no Email link. |
| `npm.cmd run site:build` | Exit 1. Page generation and TypeScript passed. Vite stopped at config load before the email scan or size check. |
| `npm.cmd run site:e2e` | Exit 1. The fresh build failed at Vite. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No browser tests ran. |
| `npm.cmd test` with the fixture and privacy guard | Exit 1. The resume step reported `resume.html: 6752 bytes`. Vitest stopped at config load. |
| `npm.cmd run site:e2e -- --list`, `npm.cmd run site:e2e:all -- --list` | Exit 0 twice each. Playwright listed 24 Chromium cases and 36 cases across all browsers. |
| `node --input-type=module` with inline assertions | Exit 0. See the direct results below. |
| `git diff --check`, `git check-ignore -- site/index.html resume.html` | Exit 0. Both generated pages are ignored. |

**Observed** — For the unset run and Vitest, a process-only Node preload intercepted private paths.
It returned false from `existsSync` and refused `readFileSync` and `readdirSync` before file access.
The unset run exercised the missing-file branch. I did not inspect the private folder.

**Observed** — The build and the Playwright server reported the same esbuild errors.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
```

Vitest reported the same directory error and `Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"`.
Automatic approval review rejected retries of `site:build`, `site:e2e` and `npm.cmd test` with `Rejected("approval request failed")`.
It gave no further reason. I did not change the sandbox or copy the repo.

**Observed** — Direct Node checks used the generated fixture HTML, jsdom and the source files.

- Nine regions referenced their own headings. All home values, bars, alt texts and image attributes matched the references.
- All 35 chips matched the checked colors. The five project links, three embedded icons, panel order and five footers passed the checks.
- The fixture address was absent from the HTML. The hidden link had no href. `initMail` set the expected mailto link and removed `hidden`.
- All nine JPEG headers matched their declared dimensions. The largest file was 57,057 bytes. The limit is 61,440 bytes.
- All six font paths resolved. The CSS had no animations or transitions.
- `gzipSync` on the three source files gave 113 bytes for `main.ts`, 361 for `email.ts` and 2,735 for `site.css`. The source total was **3,209 bytes**.

**Unverified** — Go/no-go 2 needs the actual built JavaScript and CSS total from `site/checks.ts:38-100` against 27,648 bytes.
The source measurement cannot establish a pass. Real Safari, Samsung Internet and 120 Hz remain unverified (`spec.md:358-359`).

Deviations: I used today's 150 px desktop panel width. The unset Email run simulated a missing file to protect the private folder.

Worked around: No sandbox restrictions. The direct checks cover markup and source assets only.

Hindsight: Keep the template description on one line. The head helper requires that exact spacing.

## Handoff

- **Branch and head** — `spec-017-sheet` at `8c8f6f7`. No commit or push.
- **Done** — T3 markup, styles, layout, Email setup, Playwright config, tests and report. Lint, TypeScript and direct checks passed.
- **Not done** — The production build, gzip check, Vitest, browser tests and visual comparison remain open. T3 stays unchecked.
- **Files touched** — `site/page.html`, `site/build-page.ts`, `site/src/layout.ts`, `site/src/site.css`, `site/src/email.ts`, `site/src/main.ts`, `playwright.site.config.ts`, `tests/site-e2e/page.spec.ts`, `package.json`, `docs/specs/017-new-sheet/build-T3.md`. The commands regenerated ignored `site/index.html` and `resume.html` with the fixture.
- **Next step** — Claude reviews the diff, runs `npm run site:build` with the fixture and records the gzip total. Run `npm run site:e2e` and compare both themes with today's site at the same size.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T3 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass (before and after the lead's changes) |
| Site unit tests | `npx vitest run tests/unit/site` | Pass, 11 tests |
| Full unit suite | `npm test`, then `npx vitest run` twice | Run 1: 18 failed in 6 files (file list not kept). Run 2: 5 files, the three old ones plus `castlesiege/engine/invariants.test.ts` and `castlesiege/session.test.ts`. Those two pass when run alone (with `tests/unit/site`: 45 tests), so they are load timing failures (**inferred**; T3 changes no CastleSiege code). Run 3: 15 failed, the same three old files as in T1 and T2. No failure caused by T3 |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 3,024 bytes gzip (limit 27 KiB). Email scan passes |
| R1.c output | `find dist-site -type f` | `index.html`, `assets/` (1 JS, 1 CSS, 3 TTF, 3 WOFF2), `stills/` |
| e2e | `npm run site:e2e` (fresh build with the fake address, port 4174) | Pass, 24 tests (6 checks × 4 Chromium projects), before and after the lead's changes |
| Dark still | browser pane, `prefers-color-scheme: dark`, `img.currentSrc` and the resource list | Dark: only `castlesiege-dark.jpg` is requested. Light: only `castlesiege.jpg`. Only the still in view loads at start |

**Panel width.** The builder is right (its "Deviations" line): today's desktop panel is 150 px
(`src/sheet/sheet.css:636-645`, spec 015). 280 px applies only under 761 px (`:418`). The spec's assumption 7 is
corrected.

**Look against today's site.** The lead served today's build (`npm run build`, port 4173) and the new build (port
4174) and took element screenshots of each window, the panel and the title block, in light and dark, at a
3,200 × 1,800 view, so every window is on screen. (At 1,440 × 900 the new viewport clips the windows outside the
view; that is correct, because the new sheet does not scroll.) Today's sheet scales up in a large view, so the
compare was by eye, not by pixels. At 1,440 × 900, CastleSiege and the panel are the same size in both.

- Same: the bar, the heading, the year, the status badge, the summary, the chips and their colors, the links, the
  footers, the panel (logo, links, list, Quick tools, Reset page) and the title block, in both themes.
- Different, on purpose: no ⤢ (T8), no Pause or Replay in the bars (live demos, spec 018), no marked project in
  the list (T6), and the Quick tools bars show the home text ("quick paint"), because the apps do not run (019).
- The status tags in the panel ("wip", "demo") look orange or cyan in the new screenshots and gray in today's.
  `getComputedStyle` gives the same color for each tag in both sites, in light and dark. The tint is subpixel
  text antialiasing (**inferred**: today's panel is likely on its own layer). Left for the `compare-vs-mock`
  review in T11.
- **Defect found and fixed by the lead:** in dark mode the stills were light-theme pictures (a white Castle Wars
  area where today's is navy). The lead changed:
  - `scripts/capture-stills.ts`: captures each window in light and in dark, and writes `<id>.jpg` and
    `<id>-dark.jpg`.
  - `site/build-page.ts`: each still is a `<picture>` with a `prefers-color-scheme: dark` source for the dark file.
    The `img` keeps its `src`, `width`, `height`, `loading` and `alt` (R16.b).
  - `site/src/site.css`: `.demo-area picture` is a block, like the `img`.
  - `tests/site-e2e/page.spec.ts`: R1.c expects both files for each window, and R16.b checks the dark source and the
    size of both files.
  - `docs/specs/017-new-sheet/spec.md` R16 notes the dark version.

Dark stills (`node scripts/capture-stills.ts`, quality 80, all at most 61,440 bytes; the light files came out
byte-for-byte the same sizes as in T2):

| ID | Bytes | ID | Bytes | ID | Bytes |
|---|---|---|---|---|---|
| castlesiege-dark | 49,237 | crawler-dark | 48,310 | paint-dark | 13,215 |
| castlewars-dark | 23,366 | insider-dark | 20,584 | music-dark | 50,908 |
| pentimento-dark | 33,682 | instacad-dark | 33,776 | notes-dark | 5,556 |

The lead looked at castlewars-dark, crawler-dark and music-dark: each matches today's dark theme. `notes-dark.jpg`
has the same size as `notes.jpg`, so the Notes app probably has no dark theme today (**inferred**).

Notes for later tasks:

1. In T3 the phone panel is folded with no way to open it. T6 adds the open and close (R11.d).
2. The site e2e tests need port 4174 free (`reuseExistingServer: false`). Stop any `site:preview` first.
3. Playwright 1.63 wants Firefox 1543 and WebKit 2359. The PC has 1555 and 2370, so `site:e2e:all` needs a browser
   download before T8 (ask the owner).
