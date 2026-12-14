# 017 T9 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment) |
| Date | 2026-12-14 |
| Base commit | `ac92d85` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, Playwright discovery and isolated checks passed. The sandbox blocked esbuild in Vite, Vitest and the Playwright server.
Chromium launched for the dry runs. No preview answered on port 4174.

**Unverified** — R5.a and all three Go/no-go items need the preview build. T9 stays unchecked pending the lead's review and runs.
See `docs/specs/017-new-sheet/tasks.md:3-13,60-65,71-77` and `docs/specs/017-new-sheet/spec.md:334-356`.

## Changes

**Observed** with `Get-Content` and `Select-String`.

| Check | Code |
| --- | --- |
| R5.a | `tests/site-e2e/requests.spec.ts:7-32,45-63` records context requests before navigation on all four Chromium projects. It blocks other origins. It checks the origin, method, built file and resource type. Only stills can load after input. |
| R5.a | `tests/site-e2e/requests.spec.ts:65-157` exercises pan, window drag, Home, phone pinch, wheel pan and zoom, both zoom buttons, Fit and the minimap. It uses the phone fold, InstaCAD, Notes, Reset page, Expand and Restore. |
| Go/no-go 2 | `tests/site-e2e/requests.spec.ts:23-42,98-101` marks the first input. Node gzips each initial JS and CSS response body, including split chunks. The test prints the sum and checks the 27,648-byte limit. |
| Go/no-go 3 | `tests/site-e2e/speed.spec.ts:3-34` selects headless `chromium-390`, sets 4× CPU slowdown and Fast 4G, and disables the cache. `playwright.site.config.ts:12-32` supplies the fresh build, fixture, 390 × 844 viewport and touch. |
| Go/no-go 3 | `tests/site-e2e/speed.spec.ts:35-91` collects buffered LCP and unexpected layout shifts. It opens the panel by script so the first real input is an InstaCAD tap. It checks focus and uses the longest matching Event Timing duration, including first-input. Limits are LCP below 1,500 ms, CLS zero and press below 100 ms. |
| Go/no-go 1 | `scripts/measure-phone.ts:1-59,258-276` accepts a local preview URL, a CDP endpoint and a drag selector. Dry mode launches phone emulation. The USB path opens a new tab in the existing browser. The script prints the median of 31 idle frame intervals. |
| Go/no-go 1 | `scripts/measure-phone.ts:61-131,226-240` prepares 48 moves per gesture and one point per tap. It moves the bar clear of the top edge before each drag. CDP sends each touch, waits a frame and pauses 200 ms before releasing a gesture. |
| Go/no-go 1 | `scripts/measure-phone.ts:133-210,239-255` counts missed refreshes and checks the result of each action. Each of seven actions runs three times. A failed action or a missed budget gives exit 1. |

**Derived** — The script separates input from geometry. `pathFor` reads the boxes and checks the hit target before `record` starts.
The two `state` calls surround `record` (`scripts/measure-phone.ts:237-240`). During timing, `play` uses the prepared points.
The recorder reads the first pointer timestamp and frame times only. It cancels the frame callback before the second state check.
Each tap includes 600 ms after release to cover the slide and its final paint (`scripts/measure-phone.ts:117-157`).

**Derived** — For a gap over 1.5 intervals, the script counts `round(gap / interval) - 1` missing refreshes.
It compares each missing refresh with the press time, even across the 100 ms cutoff.
Drags, pans and pinch allow none. Expand and Restore allow two through 100 ms and none later.
The checks use the window's own translation, camera coordinates, zoom and `:popover-open` (`scripts/measure-phone.ts:159-210,241-244`).

## Fast 4G source

**Observed** — I used `node --input-type=module` with `node:fs` and `node:zlib` to read the installed DevTools preset.
Playwright lists Chromium 153.0.8010.12, build 1243 (`node_modules/playwright-core/browsers.json:4-15`).
The local file was `%LOCALAPPDATA%\ms-playwright\chromium-1243\chrome-win64\resources.pak`.
Resource 51396 maps `Fast4GConditions` to `SPEED_FAST_4G`. Resource 51387 names the preset in [NetworkManager.ts](https://chromium.googlesource.com/devtools/devtools-frontend/+/main/front_end/core/sdk/NetworkManager.ts).
I read the installed resources offline.

**Derived** — The preset uses 60 × 2.75 = 165 ms latency.
It scales 9,000,000 and 1,500,000 bits/s by 0.9 and divides by eight.
CDP gets 1,012,500 bytes/s down and 168,750 bytes/s up (`tests/site-e2e/speed.spec.ts:22-30`).

## Commands and results

**Observed** — `node --version` gave `v24.15.0`. `npm.cmd --version` gave `11.12.1`.
I set `$env:npm_config_offline='true'` and `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'` for the repo checks.

| Command | Observed result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-017-sheet` at `ac92d85`. Git warned that it could not read the global ignore file. |
| `Get-Content`, `Get-ChildItem`, `Select-String` | Read the rules, spec, task, reports, references, source, configs, types and test patterns. PowerShell could not find `rg`. |
| `node node_modules/prettier/bin/prettier.cjs --write tests/site-e2e/requests.spec.ts tests/site-e2e/speed.spec.ts scripts/measure-phone.ts` | Exit 0 twice. |
| `npm.cmd run lint` | Exit 0 twice. ESLint and Prettier passed on the final files. |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 three times, including the final files. |
| `npm.cmd run site:build` | Exit 1. The fixture page and type check passed. Vite failed to load the site config. The email scan and production size check did not run. |
| `npm.cmd run site:e2e` | Exit 1. The fresh build failed at the same step. Playwright reported `Process from config.webServer was not able to start. Exit code: 1`. No tests ran. |
| `npm.cmd run site:e2e -- --list requests.spec.ts speed.spec.ts` | Exit 0 twice. Playwright listed eight cases in two files before project skips. |
| `npm.cmd test` | Exit 1. The fixture resume step printed `resume.html: 6752 bytes`. Vitest failed to load the root config before it collected tests. |
| `node scripts/measure-phone.ts --dry` | Exit 1 twice. Chromium reported `page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:4174/`. No action ran. |
| `node scripts/measure-phone.ts --dry --drag-selector=.blurb` | Exit 1 at the same navigation. The selector check still needs a running preview. |
| `node scripts/measure-phone.ts --dry --url=file:///localhost/` | Expected exit 1 before launch. The script reported `--url must point to a localhost preview`. |
| `node --input-type=module` with inline assertions | Exit 0 for the isolated checks below. Node warned that `stripTypeScriptTypes` is experimental. |
| `git diff --check`, `git check-ignore -- site/index.html resume.html` | Exit 0. Both generated pages are ignored. |

**Observed** — esbuild reported the directory error below. The build and e2e server named the site config. Vitest named the root config.

```text
Cannot read directory "../../..": Access is denied.
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\site\\vite.config.ts"
Could not resolve "C:\\Users\\rodri\\Documents\\Projects\\rargu-os\\vite.config.ts"
```

Automatic approval review rejected the retries of `npm.cmd run site:build`, `npm.cmd run site:e2e` and `npm.cmd test` with `Rejected("approval request failed")`.
It gave no further reason.

## Isolated checks

**Observed** — The inline Node checks used the T9 functions with synthetic inputs or blank Chromium pages. They loaded no site build.

- Mock responses gave 72 bytes gzip for three code files. The check rejected 28,100 bytes, a late script, another origin, an unknown still, a query and a wrong resource type.
- Frame checks covered the 1.5 interval boundary, multiple misses, pre-press frames, the 100 ms cutoff and missing data. State checks accepted seven valid actions and rejected seven unchanged states. They also rejected a pan instead of a drag and an edge drag without edge scroll.
- The CDP recorder measured a 16.7 ms idle interval on a blank touch page. It delivered five pointer presses, 145 moves and five releases. Counters saw zero calls to the guarded geometry APIs during recording.
- A synthetic 130 ms click handler exposed an early read. First-input gave 16 ms before the click entry gave 152 ms. After the two-frame wait, all nine readings matched a second read 250 ms later. The four 130 ms handlers gave 144 or 152 ms on the final run.

**Unverified** — The production request list, gzip total, LCP, CLS, press duration, 21 dry runs and wrong-target failure need the lead's checks.
The S22+ run belongs to T11. Real Safari, Samsung Internet and 120 Hz remain unverified (`docs/specs/017-new-sheet/spec.md:356-359`).

Deviations: None. No site code changed.

Worked around: No sandbox restrictions. I used no substitute server or repo copy.

Hindsight: Wait for the click's paint before reading Event Timing. A fast first-input entry can hide a slow click.

## Handoff

- **Branch and head** — `spec-017-sheet` at `ac92d85`. No commit or push.
- **Done** — The T9 tests, measurement script and report. Lint, TypeScript, discovery and isolated checks passed.
- **Not done** — Lead review, Vitest, fresh build, site e2e, preview measurements and the wrong-selector demonstration.
- **Files touched** — `tests/site-e2e/requests.spec.ts`, `tests/site-e2e/speed.spec.ts`, `scripts/measure-phone.ts`, `docs/specs/017-new-sheet/build-T9.md`. The checks regenerated ignored `site/index.html` and `resume.html` with the fixture.
- **Next step** — Claude reviews the diff and runs `npm run site:e2e` with port 4174 free. Start `npm run site:preview` after the tests. Run `node scripts/measure-phone.ts --dry`, then `node scripts/measure-phone.ts --dry --drag-selector=.blurb`. The second command must report `window did not move` and exit 1.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T9 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| New tests alone | `npx playwright test -c playwright.site.config.ts --project="chromium-*" tests/site-e2e/requests.spec.ts tests/site-e2e/speed.spec.ts` | 5 passed, 3 skipped. Initial JS and CSS 10,867 bytes gzip (Go/no-go 2). LCP 1,132 ms, CLS 0, project press 56 ms (Go/no-go 3) |
| Full suite, first run | `npm run site:e2e` | 195 passed, 1 failed: Go/no-go 3 gave LCP 1,684 ms (limit 1,500) |
| Full suite, after the lead's change | `npm run site:e2e` | 196 passed, 57 skipped. LCP 1,228 ms, CLS 0, project press 56 ms |
| All browsers | `npm run site:e2e:all` | 280 passed, 99 skipped. LCP 1,180 ms, CLS 0, project press 48 ms |
| Phone script, dry | `node scripts/measure-phone.ts --dry` (on `site:preview`) | 21/21 runs passed, refresh interval 16.70 ms, 0 missed refreshes in every run, exit 0 |
| Phone script, wrong selector | `node scripts/measure-phone.ts --dry --drag-selector=.blurb` | The 6 drag runs fail with "window did not move"; 15/21; exit 1 |

**The Go/no-go 3 failure was the test setup, not the site.** In the full suite, 8 workers share the CPU while the
cold load is timed (inferred: the same test alone gives 1,132 ms). **Lead change:** `playwright.site.config.ts` now
runs `speed.spec.ts` as its own project, `chromium-speed` (390 × 844, touch), after the four Chromium projects
(`dependencies`); the other projects ignore it. `site:e2e` still selects it (`--project=chromium-*`). In
`site:e2e:all`, Firefox and WebKit can still run at the same time; read Go/no-go 3 from `site:e2e`.

Review of the script: all geometry is read in `pathFor` and `state`, before and after the timed part
(`scripts/measure-phone.ts:61-115,237-240`). During timing it only sends touches and waits for frames
(`:117-157`). The refresh interval comes from idle frames (`:47-59`). A run fails when its action did not happen
(`:180-210`). On the phone it connects over CDP and closes only its own tab (`:258-276`). **Unverified:** Go/no-go 1
on the S22+ (T11).
