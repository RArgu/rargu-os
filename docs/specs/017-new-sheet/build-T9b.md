# 017 T9b build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `8f3eb93` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, test discovery and the fixture markup check passed.
The local comparison passed the geometry and focus checks in headless Chromium and WebKit.
The sandbox blocked esbuild before Vite, Vitest or the Playwright server could start.

**Unverified** — The production gzip total, site tests including R17.c, and screenshots need the lead's run.
T9b stays unchecked under `docs/specs/017-new-sheet/tasks.md:3-13,66-73`.

## Design and changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

| Location | Change |
| --- | --- |
| `site/build-page.ts:178-188,201-205` | Each bar gets four inline SVGs on a 12 × 12 grid. Each path uses integer coordinates, `crispEdges` and `currentColor`. Each SVG has `aria-hidden="true"` and `focusable="false"`. The buttons keep their labels. |
| `site/src/site.css:271-296,780-783` | Grid alignment centers each visible icon. Pointer events reach the bar or button. A press moves the icon down 1 px with no transition. Only hover-capable pointers get a 12% ink tint, outside keyboard focus. |
| `site/src/site.css:297-302,317-337,452-454` | Fine pointers get a 12 px icon in a 20 × 18 px button. Coarse pointers get a 24 px icon in a 44 px button. The existing bar zoom scales both together and resets to 1 in the popover. |
| `site/src/expand.ts:77-94`, `site/src/site.css:482-486` | Both SVGs stay in the button. The existing `popover` attribute selects the drawing when the label changes. The swap is instant in both motion modes. The window keeps its R14 transition. |
| `tests/site-e2e/icons.spec.ts:10-34,36-64,66-80` | Check all nine bars, button names, empty button text and decorative SVGs. Compare the two drawings. Check each reduced-motion swap and the animation count in the next frame. Check the computed translation during a mouse press and after release. |
| `tools/icons-compare.html:7,31-76,80-127` | The local page uses the site CSS. It pairs old and new bars at 100% and 200% in light and dark, including Notes in each theme. Each pair shows both button states. |

**Derived** — The grip has two columns of three 2 × 2 dots to mark the drag area.
The house has a stepped roof and an open doorway. Its wider base leaves one empty row below it.
Expand uses four open corners to suggest a larger frame. Restore shows a smaller window over a second frame.
The 2-unit edges match the button border. Neither drawing has a diagonal (`site/build-page.ts:179-184`).

**Derived** — The 2 px border leaves a 16 × 14 px interior. The SVG starts 4 px right and 3 px down from the outer corner.
The previous inset ring left only 10 × 8 px at 100% zoom. It would overlap the artwork.
The fine-pointer ring now sits outside the button with a 1 px band of button color on each side.
The coarse-pointer ring stays inside the larger button (`site/src/site.css:282-302,325-337`).
The camera can still translate the entire window by a fraction of a pixel (`site/src/main.ts:109`).

## Commands and results

**Observed** — `node --version` gave `v24.15.0`. `npm.cmd --version` gave `11.12.1`.
I set `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` and `$env:npm_config_offline='true'` for the checks.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git branch --show-current`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `8f3eb93`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git grep`, `git diff` | Read the rules, skills, spec, task, mock, source, tests and diff. PowerShell could not find `rg`. A lookup of Playwright's internal `lib/server/browserType.js` found no file. |
| `node node_modules/prettier/bin/prettier.cjs --write site/build-page.ts site/src/expand.ts site/src/site.css tests/site-e2e/icons.spec.ts` | Exit 0. Only the new test needed formatting. |
| `npm.cmd run lint` | Exit 0. ESLint passed. Prettier printed `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0. No diagnostics. |
| `npm.cmd run site:build` | Exit 1. The fixture page and type check passed. Vite failed to load the site config. The email scan and Go/no-go 2 did not run. |
| `npm.cmd run site:e2e` | Exit 1. The fresh build failed at the same step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No tests ran. |
| `npm.cmd run site:e2e -- --list icons.spec.ts` | Exit 0. Playwright listed 12 cases across four Chromium projects before skips. |
| `npm.cmd test` | Exit 1. The fixture step printed `resume.html: 6752 bytes`. Vitest failed to load the root config before test collection. |
| `git diff --check`, `git check-ignore -- tools/icons-compare.html site/index.html resume.html` | Exit 0. Git ignores all three files. |

**Observed** — esbuild reported the directory error below. Vite and Playwright named the site config. Vitest named the root config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
```

Automatic approval review rejected retries of `npm.cmd run site:build`, `npm.cmd run site:e2e` and `npm.cmd test`.
It returned `Rejected("approval request failed")` with no further reason.

## Isolated checks

**Observed** — I used `node --input-type=module` with inline assertions. The browser checks opened only the local comparison file.

- The JSDOM check called `buildPage()` with the fixture. Before the edit it failed with `0 !== 4` SVGs in the first bar, exit 1.
  After the edit it found nine bars, 18 named buttons without glyphs, and 36 decorative SVGs, exit 0.
- Headless Chromium checked fine pointers at device pixel ratios 1 and 2 and a coarse pointer at 2.625.
  Headless WebKit checked a fine pointer at 1. The final run passed, exit 0.
  All 32 visible SVGs per run had whole CSS pixel positions. Every button icon was centered.
  The mouse press gave `0px 1px` and release gave `none`.
- The comparison used the R17.c color calculation from `tests/site-e2e/keyboard.spec.ts:4-10,96-121`.
  All 12 visible SVG buttons at 100% per run passed. The ratios were 7.831:1 in light, 6.413:1 in dark and 8.831:1 in Notes.
- Chromium matched the four sample paths to the fixture page. With reduced motion, changing the sample's popover attribute gave zero animations in both directions.
  With bar zoom 46/44, the icon measured 25.078125 px in a 46 px button. The expanded sample measured 24 px in 44 px. Exit 0.
- The first WebKit file load in offline mode failed with `WebKit encountered an internal error`, exit 1.
  It passed with HTTP and HTTPS requests blocked by Playwright. Firefox timed out at launch after 180,000 ms and again after 10,000 ms, exit 1 each.
- Node's `gzipSync` compared the source files with `git show HEAD:<path>` after line ending normalization, exit 0.
  CSS went from 4,514 to 4,693 bytes. `expand.ts` went from 1,758 to 1,731 bytes.
  The production limit applies to the built JS and CSS (`site/checks.ts:38-41,65-92`).

**Unverified** — The lead still needs the site run and visual checks for sharpness at each pixel ratio.
Firefox, real Safari, Samsung Internet, the S22+ and 120 Hz remain unverified.

Deviations: None. D8 permits an instant swap. The existing popover attribute supplies the state.

Worked around: None. I used no substitute server or repo copy.

Hindsight: Check the space inside the focus ring before choosing the icon size.

## Handoff

- **Branch and head** — `spec-017-sheet` at `8f3eb93`. No commit or push.
- **Done** — T9b code, tests, local comparison and report. Lint, TypeScript and test discovery passed. Chromium and WebKit passed the comparison checks.
- **Not done** — Lead review, production build, Go/no-go 2, Vitest, site e2e including R17.c, Firefox and screenshots.
- **Files touched** — `site/build-page.ts`, `site/src/expand.ts`, `site/src/site.css`, `tests/site-e2e/icons.spec.ts`, `docs/specs/017-new-sheet/build-T9b.md` and local `tools/icons-compare.html`. The checks regenerated ignored `site/index.html` and `resume.html` with the fixture.
- **Next step** — Claude reviews the diff and runs `npm test`, `npm run site:build` and `npm run site:e2e` with the fixture. Check R17.c and the 27 KiB gzip limit. Capture the pairs in `tools/icons-compare.html` and inspect the bars on the sheet at pixel ratios 1, 2 and 2.625.
- **Method** — agent-skills: better-ui (read)

## Lead verification (Claude, 2026-12-14)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T9b changes uncommitted. **observed**

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| Build and size | `npm run site:build` | Pass. Initial JS and CSS 10,965 bytes gzip (limit 27 KiB; +98 bytes for the icons) |
| e2e | `npm run site:e2e` | 206 passed, 59 skipped, first run. Go/no-go 3: LCP 1,032 ms, CLS 0, project press 56 ms |
| Icons and focus in Firefox and WebKit | `npx playwright test -c playwright.site.config.ts --project=firefox --project=webkit tests/site-e2e/icons.spec.ts tests/site-e2e/keyboard.spec.ts` | 12 passed |
| Look | `tools/icons-compare.html` (Playwright screenshot, sent to the owner) and the bar on the preview at 1280 × 800 and at 412 × 760 with pixel ratio 2.625 | The four icons sit on whole pixels at 100% and 200%, in light, dark and Notes. On the phone the 24 px icons are sharp. Expand (four corners) and Restore (two windows) are different shapes |

Review: the icons are four paths on one 12 × 12 grid in `currentColor` (`site/build-page.ts`). The Expand button holds
both icons, and the `popover` attribute selects the one that shows, so expand.ts no longer writes text
(`site/src/site.css`, `site/src/expand.ts`). The press moves the icon 1 px with no transition. The desktop focus ring
moved outside the 18 px button with a 4 px chrome halo, so it does not cover the icon; R17.c still passes. The swap
is instant (no animation), which D8 allows.

**Owner judgment (2026-12-14):** "New icons are better, keep them." (from the comparison image). The owner sees them
again at the preview in T11.
