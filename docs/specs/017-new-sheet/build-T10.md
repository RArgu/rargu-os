# 017 T10 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-14 |
| Base commit | `68be55e` |
| Machine | Owner's Windows 11 PC |

**Observed** — The R20 docs are ready for review. Lint passed with `npm.cmd run lint`.
The Markdown checks below passed separately. The lint script excludes Markdown (`package.json:21`).

**Unverified** — Claude owns the R19 build comparison and the test runs (`docs/specs/017-new-sheet/tasks.md:74-78`).

## Changes

**Observed** with `Get-Content`, `Select-String` and `git diff`.

- `README.md:56-75` describes the separate build, the switch in 020 and all six commands in `package.json:15-20`.
  The four Chromium projects precede `chromium-speed` (`playwright.site.config.ts:7-13,40-49`).
  The stills use today's preview on port 4173 (`scripts/capture-stills.ts:1,132,146-172`).
  The S22+ measurement uses port 4174. `--dry` uses desktop Chromium (`scripts/measure-phone.ts:1-12,258-268`).
- `AGENTS.md:41-42` lists the same six commands. No rule changed.
- `docs/specs/README.md:29` updates the existing 017 row to **Built**. T1 to T10 are done in the index.
  The owner preview remains pending in T11. I left the task boxes for the lead.
- `site/README.md:15-18` distinguishes the cover and **Done** from **Restore**.
  Esc restores the cover on the sheet and restores the window in expanded view
  (`site/src/live.ts:19-42,67-77`, `site/src/expand.ts:103-142`).
  Expand and Restore share a button with two inline SVG icons (`site/build-page.ts:186-188,204`, `site/src/site.css:482-486`).

**Derived** — The cover can activate an expanded window, but the camera cannot pan or fit its width then.
The input and camera handlers skip those actions during Expand (`site/src/gestures.ts:70`, `site/src/live.ts:44-65`, `site/src/main.ts:126-132`).

## Commands and results

**Observed** in PowerShell at the repo root.

| Command | Result |
| --- | --- |
| `git branch --show-current`, `git rev-parse --short HEAD` | Exit 0. `spec-017-sheet`, `68be55e`. |
| `git status --short -- README.md AGENTS.md docs/specs/README.md site/README.md docs/specs/017-new-sheet/build-T10.md` | Exit 0. No changes at the start. Git warned that it could not read the global ignore file. |
| `Get-ChildItem`, `Get-Content`, `Select-Object`, `Select-String`, `ForEach-Object` | Read the rules, skills, spec, tasks, T1 through T9b reports, docs, config and source. Located the lines above. |
| `npm run lint` | Exit 1 before lint started. PowerShell blocked the unsigned `C:\Program Files\nodejs\npm.ps1` with `PSSecurityException` and `UnauthorizedAccess`. |
| `npm.cmd run lint` | Exit 0. ESLint passed. Prettier printed `All matched files use Prettier code style!` |
| `node --input-type=module` with inline assertions using `marked` and `jsdom` | Exit 0. The four Markdown checks printed the lines below. |
| `git diff`, `git diff --stat`, `git diff --unified=0` with doc paths | Exit 0. Reviewed the edits and line numbers. |
| `git diff --check -- README.md AGENTS.md docs/specs/README.md site/README.md` | Exit 0. No output. |

```text
README.md and AGENTS.md match package.json: 6 site commands
Spec link and both scripts exist. No local-only links.
Spec 017: one five-column row, Built, owner preview pending in T11
Live area example and input instructions render.
```

Deviations: None. Both command lists include `site:dev` from `package.json:16`.

Worked around: I used the Windows npm launcher after PowerShell blocked `npm.ps1`. I left the execution policy unchanged.

Hindsight: Check the lint file patterns first. The Markdown tables need a separate check.

## Handoff

- **Branch and head** — `spec-017-sheet` at `68be55e`. No commit, push or deploy.
- **Done** — R20 docs and this report. Lint and the Markdown checks passed.
- **Not done** — Claude owns the R19 comparison and the test runs. The owner preview belongs to T11.
- **Files touched** — `README.md`, `AGENTS.md`, `docs/specs/README.md`, `site/README.md`, `docs/specs/017-new-sheet/build-T10.md`.
- **Next step** — Claude reviews the diff, compares the two `dist/` builds by file and SHA-256, and runs the checks in `docs/specs/017-new-sheet/tasks.md:76-77`.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-14)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet`. **observed** unless marked.

**R19.a, the live site's build.** `npm run build` in two clean, detached worktrees: `main` (`ecfd4e5`) and the branch
(`68be55e`), each with the repo's `node_modules` linked, then `sha256sum` of every file in `dist/`.

| Build input | Result |
|---|---|
| No email file in either worktree (the private file is git-ignored) | **Identical:** 45 files, the same SHA-256 each |
| `DPOS_EMAIL=tests/fixtures/sheet-content/email.json` for both | **Identical:** 45 files |

A first try built `main` in a worktree and the branch in the main checkout. Their `index.html` differed only in the
Email link: the checkout has the owner's private email file and the worktree has none
(`scripts/email-parts.ts:6-9` reads it at a fixed path). That is a difference in content files, not in code, so the
lead built both in clean worktrees. In that first try the lead's diff printed the two parts of the address into the
session log; no file was written or committed.

**Code outside `site/`.** `git diff main --stat` over `package.json`, `package-lock.json`, `src/`, `index.html`,
`vite.config.ts`, `content/`, `public/` and `scripts/`: only `package.json` (the `site:*` lines) and the two new
scripts (`capture-stills.ts`, `measure-phone.ts`).

| Check | Command | Result |
|---|---|---|
| Unit | `npx vitest run` | 3 files fail, 62 pass: `alphabeta.test.ts` (timing), `check-no-email.test.ts` and `demo-contrast.test.ts` (Windows `\` paths). They fail on `main` too (build-T1.md). No new failure |
| Live e2e | `npm run e2e` | 454 passed, 6 failed |
| The 6, alone | `npx playwright test <the six> --workers=1` | 3 pass alone (`castlesiege-sheet-perf.spec.ts:265` Easy and Normal, `sheet-windows.spec.ts:907` flick): load-sensitive. 3 still fail |
| The 3, on `main` | the same command in a clean `main` worktree | The same 3 fail on `main`: `castlesiege-sheet-perf.spec.ts:494` (longest task), `compact-sheet.spec.ts:572` (tap timeout), `compact-sheet.spec.ts:650` (mark attribute). Pre-existing, not caused by 017 |
| Docs | review of the diff | README.md has the 017 section and the `site:*` commands; AGENTS.md lists them; the 017 row in docs/specs/README.md says built, owner preview pending; site/README.md matches the code. `npm run lint` passes (it does not check Markdown; `README.md` and `docs/specs/README.md` had Prettier warnings before T10) |

**R19 status:** the build output is identical (R19.a passes). "`npm test` and `npm run e2e` pass" holds as "no new
failure": 3 unit files and 3 e2e tests fail on `main` on this PC too. Fixing them changes the live site's tests;
that needs the owner's OK (Boundaries: ask first).
