# 017 T11 minimap view box

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `35adf90` |
| Machine | Owner's Windows 11 PC |

## Change

The owner reported split sides at the T11 preview on 2026-12-14. The lead saw the split at a device pixel ratio of 1.25.

**Observed** with `git diff` and `git grep`

- `site/src/minimap.ts:30-33,69-89` draws one view box. It snaps the screen center and both half-sizes to device pixels.
  It uses the cached map origin. A position change alone writes only the box transform.
  Each dimension has its own check before a style write. The draw path reads no layout.
- `site/src/site.css:88-90,738-755` gives the box a solid 2 CSS px border in `var(--accent-2)` and no fill.
  Only the marks scale from 1 px. I chose a 6 CSS px minimum before snapping to keep an opening between the borders at extreme distances.
- `site/src/minimap.ts:42-67,92-134` keeps the R10 mapping, held projection, centered 2 px minimum for marks and pointer controls.
  The box can cross the map edge during a press. The map still clips it at `site/src/site.css:724-733`.

## Regression test

**Observed** with `git diff` and `git grep`

- `tests/site-e2e/minimap.spec.ts:172-220` measures the map and the windows after the camera transform.
  It uses their bounds and the viewport to calculate the expected view independently of the painted border.
  It checks all four edges and both dimensions within 1 CSS px.
- `tests/site-e2e/minimap.spec.ts:222-264` sets the device scale to 1.25.
  The profiles include 1280 × 800, 390 × 844 and 360 × 640 (`playwright.site.config.ts:5-6,30-39`).
  On load, after a pan and after a zoom, it checks one box, four equal solid borders and whole device pixels.
  It reads the computed style once per check.
- `tests/site-e2e/minimap.spec.ts:266-324` uses the unrounded projection for the 5,000 px drag, click and grab assertions.
  The existing 1 px tolerance stays in place.

**Derived** from `git grep -n -E 'const edges|paint\(edges' HEAD -- site/src/minimap.ts` — The old code creates four spans at line 30.
It would fail the one-box assertion at `tests/site-e2e/minimap.spec.ts:195`. I did not run Playwright on either revision.

## Commands and results

**Observed** in PowerShell at the repository root. I used the following settings for the Node and npm checks.

```powershell
$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'
$env:npm_config_offline='true'
```

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git rev-parse --short HEAD` | Exit 0. Clean start on `spec-017-sheet` at `35adf90`. Git warned that it could not read the global ignore file. |
| `Get-Location`, `Get-ChildItem`, `Get-Content`, `Select-Object`, `Select-String`, `git grep` | Inspected the instructions, spec, earlier reports, code, tests, configuration and line numbers. A search for layout counts in earlier reports returned no matches (exit 1). |
| `rg -n` | Both searches gave `CommandNotFoundException`. I used `git grep` for the spec and callers. |
| `node node_modules/prettier/bin/prettier.cjs --write site/src/minimap.ts site/src/site.css tests/site-e2e/minimap.spec.ts` | Exit 0 twice. The first run formatted both TypeScript files. The second formatted only `minimap.ts`. CSS was unchanged by Prettier. |
| `npm run lint` | Exit 1. PowerShell rejected the unsigned `C:\Program Files\nodejs\npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `npm.cmd run lint` | Exit 0 twice. ESLint passed. Prettier reported `All matched files use Prettier code style!` |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 twice. No diagnostics. |
| `node --input-type=module` | Exit 0. The inline geometry check produced the output below. |
| `git diff`, `git diff --stat`, `git ls-files --eol`, `git diff --check` | Exit 0. Three tracked files changed. All three use LF. No whitespace errors. |

**Observed** — The Node check called the real `minimap().draw` with simulated elements, the nine layout slots and fixed map dimensions.
It used the four Chromium viewport sizes at pixel ratios 1, 1.25, 1.5, 2 and 3.
It checked device pixels, camera geometry, repeated size writes and the 2 px marks after a 100,000 px pan.

```text
1280 x 800 DPR 1, pan frames with size writes: 5
761 x 700 DPR 1, pan frames with size writes: 5
Mapped rectangles: 190 maximum difference in CSS px: 0.9987
```

**Unverified** — Size writes do not measure Chromium layouts. R7 still needs `tests/site-e2e/camera.spec.ts:462-495` and `tests/site-e2e/windows.spec.ts:73-139`.
Go/no-go 2 still needs the production gzip check at `site/checks.ts:38,70,89-90`.
I left the build, Vitest, Playwright and preview to the lead. I did not start esbuild or request escalation.

Deviations: None. The requested handoff is the only file outside the three code and test paths.

Worked around: None. The Windows npm launcher ran in the same sandbox.

Hindsight: A pan can change the map scale when the viewport extends past the windows. Keep the unrounded scale for input checks.

## Handoff

- **Branch and head** — `spec-017-sheet` at `35adf90`. No commit, push or deploy.
- **Done** — One bordered view box, device pixel snapping, guarded size writes and regression coverage. Lint, TypeScript and the Node geometry check passed.
- **Not done** — Browser verification, actual layout counts, production gzip size and the owner preview.
- **Files touched** — `site/src/minimap.ts`, `site/src/site.css`, `tests/site-e2e/minimap.spec.ts` and `docs/specs/017-new-sheet/build-T11-minimap.md`.
- **Next step** — Claude reviews the diff and runs the build and suites with the fixture. Check the 27 KiB limit, R7 and the corners at 1.25× and on the phone.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

**observed** on the owner's PC, base `35adf90`, the change uncommitted. The diff draws the view box as one span
(`.view`, a 2 px border; `box-sizing: border-box` is global, `site/src/site.css:89`), placed by `translate` on whole
device pixels, with width and height written only when they change. No layout read in `draw()`.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass |
| Build and size | `DPOS_EMAIL=tests/fixtures/sheet-content/email.json npm run site:build` | Pass, 11,409 bytes gzip |
| Site e2e | `npm run site:e2e` | 236 passed, 0 failed (R7.a and R7.b included) |
| Tests on the old code | `minimap.ts` and `site.css` stashed, rebuilt, `minimap.spec.ts` in all projects | 18 failed, 35 passed (the new fractional-scale test fails in every project). Restored after |

Not yet: the owner's look at the preview.
