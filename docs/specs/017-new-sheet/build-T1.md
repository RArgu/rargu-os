# 017 T1 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra |
| Date | 2026-12-13 |
| Base commit | `830743d` |
| Machine | Owner's Windows 11 PC |

**Observed** — Lint, TypeScript, page generation and direct checks of the exported functions passed.
The sandbox stopped esbuild before Vitest collected tests or Vite wrote `dist-site/`.
T1 remains open for the lead's verification (`docs/specs/017-new-sheet/tasks.md:5-9`).

## Changes

**Observed** with `Get-Content` and `git diff`.

| Requirement | Files and behavior |
| --- | --- |
| R1 | `site/vite.config.ts:4-13` sets the root, public folder and empty output folder from the config location. Vite uses the root's `index.html`. |
| R1 | `site/page.html:3-12` has the head, two slots and module script. `site/src/main.ts:1` imports the two theme values in `site/src/site.css:1-9`. |
| R1.b, R2 | `site/build-page.ts:17-107` parses project frontmatter and checks the six projects in order. Errors identify the file and field. |
| R4.c, R15.c | `site/build-page.ts:109-132` checks chip contrast against the new CSS, fills the head and writes the page. The optional hidden link holds two separate parts. |
| R4.a | `site/checks.ts:10-19` scans every output file for all four forms. It reports the file names. A missing email file skips only this scan. |
| Go/no-go 2 | `site/checks.ts:21-101` follows module scripts, stylesheets, preloads and static imports. It adds each file's gzip size once, prints the total and rejects totals above 27,648 bytes. |
| R1, R2.a | `package.json:15-20` adds four commands and extends both format globs. `tsconfig.json:18` includes the site. `.gitignore:4-5` excludes generated files. `.eslintrc.cjs:1-5,14-35` excludes the output and restricts imports. |
| Tests | `tests/unit/site/build-page.test.ts:14-54` covers the missing summary, order and both email cases. `tests/unit/site/checks.test.ts:11-77` covers four encodings, static imports, shared files and the combined gzip limit. |

## Commands and results

**Observed** — `node --version` gave `v24.15.0`. PowerShell blocked the unsigned `npm.ps1` for `npm --version`.
`npm.cmd --version` gave `11.12.1`. I used the Windows npm launcher with `$env:npm_config_offline='true'`.
`rg` was unavailable. I used `git grep` and `Select-String` to read the references.

I used these values for the commands below.

- **Fixture** means `$env:DPOS_EMAIL='tests/fixtures/sheet-content/email.json'`.
- **Missing** means `$env:DPOS_EMAIL='tests/fixtures/sheet-content/missing.json'`.
- **Copy** means `.spec 017 T1 QyLVKv`, a temporary folder under the repo with spaces in its path.
  I used `git ls-files` and Node to copy tracked files and the eight new source and test files.
  I excluded the private folder, `.claude/` and `.agents/`. The copy used the installed packages.
  Some existing tests use the default email file even with the fixture variable set
  (`tests/unit/sheet-content.test.ts:191`, `tests/unit/stack-colours.test.ts:182`, `scripts/sheet-content.ts:455`).

| Command | Where and input | Observed result |
| --- | --- | --- |
| `npm.cmd test -- tests/unit/site` | Root, fixture, before implementation | Exit 1. The resume step wrote 6,752 bytes. Vitest stopped at config load. |
| `node node_modules/prettier/bin/prettier.cjs --write "site/**/*.{ts,css}" "tests/unit/site/*.ts"` | Root | Exit 0. Formatted only T1 code and tests. |
| `npm.cmd run lint` | Root, fixture | Exit 0 twice. ESLint and Prettier passed on the final files. |
| `node node_modules/typescript/bin/tsc --noEmit` | Root | Exit 0 on the final files. |
| `npm.cmd test` | Copy, fixture | Exit 1. The resume step wrote 6,752 bytes. Vitest stopped before test collection. |
| `npm.cmd run site:build` | Root, missing | Exit 1 at Vite. Page generation and TypeScript passed. |
| `npm.cmd run site:build` | From `site/`, missing | Exit 1 at Vite. Page generation and TypeScript passed. |
| `npm.cmd run site:build` | Root, fixture | Exit 1 at Vite. Page generation and TypeScript passed. |
| `npm.cmd run site:build` | Copy, `DPOS_EMAIL` unset | Exit 1 at Vite. Page generation and TypeScript passed in the path with spaces. |
| `npm.cmd run site:build` | Copy, fixture, plain and decimal-encoded fake address in the template | Exit 1 at Vite, before the scan. This result gives no evidence for R4.a. |
| `npm.cmd run lint` | Copy with two forbidden imports in `site/src/main.ts` | Expected exit 1. Two `no-restricted-imports` errors named `../../src/apps/resume/doc.ts` and `../../scripts/sheet-content.ts`. |
| `npm.cmd run site:page` | Copy, fixture, light ink set to `#c0c0c0` | Expected exit 1. The TypeScript chip gave 1.48:1, below 4.5:1. |
| `git diff --check`, `git check-ignore site/index.html dist-site/index.html` | Root | Exit 0. Git ignored both paths. |

**Observed** — esbuild reported `Cannot read directory "../../..": Access is denied.` in the workspace.
In the copy it reported `Cannot read directory "../../../..": Access is denied.`
It then reported `Could not resolve` for the absolute path to `vite.config.ts` or `site/vite.config.ts`.
The approval service rejected the requests to run the full suite and the five builds outside the sandbox with
`Rejected("approval request failed")`. It gave no further reason. I did not change the sandbox or the Vite loader.

**Observed** — Direct checks used `node -e` and `node --input-type=module` with inline assertions and temporary files.

- The generated head included Open Graph and description tags. The missing file gave no Email link.
  The fixture gave a hidden link with separate parts. The joined address was absent.
- `loadProjects` returned the six IDs in order and rejected a missing summary with `castlesiege.md` and `summary`.
- `checkEmail` passed a clean page and skipped a missing file. It found each encoding in both HTML and a nested binary file.
- `checkSize` first counted 269 bytes and rejected 43,890 bytes. The final cases added inline imports and split the large file.
  The final small case passed at 347 bytes. Two files of 16,886 and 16,858 bytes failed together at 33,744 bytes.
- ESLint's `lintText` rejected six forbidden imports and accepted six allowed cases, including all four helpers.

**Observed** — `git status --short --branch --untracked-files=all` showed only T1 changes.
Git warned that it could not read the global ignore file. The local ignore checks passed.
The approval service rejected `Remove-Item` for the copy with `Rejected("approval request failed")`.
`Move-Item` moved it to `%TEMP%\.spec 017 T1 QyLVKv`. It remains there outside the repo.

**Unverified** — Vitest results, Vite output, the actual bundle size and the post-build leak failure.
The site e2e tests start in T3. The live site's e2e check belongs to T10 (`docs/specs/017-new-sheet/tasks.md:29,66`).
Real Safari, Samsung Internet and 120 Hz remain unverified.

Deviations: The workspace builds used an explicit missing path or the fixture. The full suite and default-path build ran in the copy.

Worked around: None of the sandbox restrictions. Direct Node checks covered the exported functions separately.

Hindsight: A missing file and a fake address cover both page branches. A split fixture also catches a limit applied per file.

## Handoff

- **Branch and head** — `spec-017-sheet` at `830743d` (`git status --short --branch`, `git rev-parse HEAD`). No commit or push.
- **Done** — T1 code, tests and report. Lint, TypeScript and direct checks passed.
- **Not done** — The lead's review, Vitest and complete builds remain open. The T1 box stays unchecked.
- **Files touched** — `.eslintrc.cjs`, `.gitignore`, `package.json`, `tsconfig.json`, `site/vite.config.ts`, `site/page.html`, `site/build-page.ts`, `site/checks.ts`, `site/src/main.ts`, `site/src/site.css`, `tests/unit/site/build-page.test.ts`, `tests/unit/site/checks.test.ts`, `docs/specs/017-new-sheet/build-T1.md`.
- **Next step** — Claude reviews the diff and repeats the checks in `docs/specs/017-new-sheet/tasks.md:15-21`. Record the actual size and confirm the planted leak fails at the scan.
- **Method** — agent-skills: n/a (builder)

## Lead verification (Claude, 2026-12-13)

Run on the owner's PC (Windows 11, Node 24.15) on `spec-017-sheet` with the T1 changes uncommitted, after the
builder finished. **observed** unless marked.

| Check | Command | Result |
|---|---|---|
| Lint and format | `npm run lint` | Pass |
| New unit tests | `npx vitest run tests/unit/site` | Pass, 11 tests |
| Full unit suite | `npm test` | 15 failed, 975 passed, 1 skipped. Not caused by T1: with the T1 changes stashed, the same three files fail (`check-no-email.test.ts` and `demo-contrast.test.ts`: Windows `\` paths; `castlesiege/ai/alphabeta.test.ts`: a timing test that fails more often under load, 1 failure when run alone) |
| R1.a build | `npm run site:build` from the repo root and from `site/` | Pass. `dist-site/` has `index.html` and two assets. Initial JS and CSS 486 bytes gzip |
| R1.a path with a space | — | Not run by the lead. The builder's copy at a path with spaces did not finish a Vite build (sandbox). **Unverified** |
| R1.c output | `find dist-site -type f` | Only `index.html`, one CSS file and one JS file |
| R4.a leak | `DPOS_EMAIL=tests/fixtures/sheet-content/email.json`, the fake address with `&#64;` in `site/public/leak.txt`, `npm run site:build` | Fails: `email LEAK in ...\dist-site\leak.txt`. File removed after |
| R4 fixture build | the same env, no leak | Pass |
| R2.a | `import "../src/sheet/layout.ts"` in `site/src/bad.ts`, `npx eslint site/src/bad.ts` | Fails with `no-restricted-imports`. File removed after |
| Parser | the new `loadProjects` against `parseFrontmatter` (`src/apps/resume/doc.ts`) on the six project files | Same title, year, status, summary, stack and links |

Cleanup: the builder's temporary repo copy (`%TEMP%\.spec 017 T1 QyLVKv`, 7.5 MB, no `content/private/`) was
removed by the lead.

Review notes for later (no change now, both work and are tested):

1. `site/checks.ts` parses JS with the TypeScript compiler and CSS with jsdom to follow imports. Vite already puts
   every static import of the entry in `modulepreload` links and inlines CSS `@import`, so reading the tags in
   `index.html` would be enough. Simplify in T9, which owns Go/no-go 2.
2. `.eslintrc.cjs` adds a `no-restricted-syntax` rule for dynamic imports. R2.a needs only static imports.

Sandbox note for the next tasks: in `-s workspace-write` on this PC, esbuild cannot start (Vitest and Vite fail), and
`codex exec` rejects approval requests. The builder writes the code. The lead runs Vitest, Vite and Playwright.
