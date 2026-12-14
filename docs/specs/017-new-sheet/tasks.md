# 017 tasks

Ordered by dependency. Check a box only after its verification has run.

**How each task runs.** The builder is the Codex model `gpt-6.3-astra` in write mode (`-s workspace-write`), one
task at a time, on branch `spec-017-sheet`, from a clean `git status`. The builder writes the code, the tests and
`build-T<n>.md`. The lead (Claude) reads the whole diff, runs the task's Verify commands, and adds the results to the
report before the box is checked. A task that needs a new package, Vite 8, or a change to the live site's code stops
and asks the owner (spec Boundaries).

**Every report:** `build-T<n>.md` in the form of `spec-driven` step 5: a provenance header, the changes with
`path:line`, the commands and results, the three lines `Deviations:`, `Worked around:`, `Hindsight:`, and the
`## Handoff` block last.

- [x] **T1** Build skeleton: config, page script, build checks, lint rule (R1, R2, R4, R15.c, Go/no-go 2)
  - Acceptance: R1.a, R1.b, R2.a, R4.a, R4.c, R15.c. `site:build` runs a size check (27 KiB gzip for all JS and CSS
    that the page loads before the first input) and fails over it.
  - Verify: `npm run lint`; `npm test` (`tests/unit/site/build-page.test.ts`, `checks.test.ts`);
    `npm run site:build`; the same from another working folder; `DPOS_EMAIL=tests/fixtures/sheet-content/email.json
    npm run site:build` with a planted leak (fails) and without it (passes)
  - Files: `site/vite.config.ts`, `site/page.html` (slots only), `site/build-page.ts`, `site/checks.ts`; the `site:*`
    lines in `package.json`, `.gitignore`, `tsconfig.json`, `.eslintrc.cjs` and the format globs
- [x] **T2** Still pictures (R16)
  - Acceptance: one JPEG of at most 60 KB for each of the nine windows, of today's demo area at its home size; alt
    texts listed in the report
  - Verify: `npm run build && npm run preview`, then `node scripts/capture-stills.ts`; file sizes in the report;
    the lead looks at each picture
  - Files: `scripts/capture-stills.ts`, `site/public/stills/*.jpg`
- [x] **T3** Page and styles, HTML first (R3, R4.b, R11 markup, R16 markup, R17.b)
  - Acceptance: R1.c, R3.a (JavaScript off), R3.b, R4.b, R16.b, R17.b. The look matches today's site at the same size
    (paper, panel, windows, chips, title block, both themes), apart from the spec's changes.
  - Verify: `npm run site:build`; `npm run site:e2e` (`page.spec.ts`)
  - Files: `site/page.html`, `site/build-page.ts`, `site/src/site.css`, `site/src/layout.ts`, `site/src/email.ts`,
    `playwright.site.config.ts`, `tests/site-e2e/page.spec.ts`
- [x] **T4** Camera, pan, zoom, grid, start view (R6, R7, R8, R12, R15.a camera part, R3.a script error)
  - Acceptance: R3.a (the script throws), R6.a to R6.f, R7.a, R7.b, R8.a, R12.a, R15.a (camera moves and glide)
  - Verify: `npm test` (`camera.test.ts`); `npm run site:e2e` (`camera.spec.ts`)
  - Files: `site/src/camera.ts`, `site/src/main.ts`, `site/src/gestures.ts`, `tests/unit/site/camera.test.ts`,
    `tests/site-e2e/camera.spec.ts`
- [x] **T5** Windows: drag, front, home, keyboard (R9, R17)
  - Acceptance: R9.a to R9.g, R17.a, R17.c
  - Verify: `npm run site:e2e` (`windows.spec.ts`, `keyboard.spec.ts`)
  - Files: `site/src/windows.ts`, `site/src/gestures.ts`, `site/src/site.css`, `tests/site-e2e/windows.spec.ts`,
    `tests/site-e2e/keyboard.spec.ts`
- [x] **T6** Minimap and panel (R10, R11)
  - Acceptance: R10.a to R10.d, R11.a to R11.d
  - Verify: `npm run site:e2e` (`minimap.spec.ts`, `panel.spec.ts`)
  - Files: `site/src/minimap.ts`, `site/src/panel.ts`, `site/src/main.ts`, `tests/site-e2e/minimap.spec.ts`,
    `tests/site-e2e/panel.spec.ts`
- [x] **T7** Touch rules and "tap to use" (R13, R20 live area)
  - Acceptance: R13.a to R13.g; `site/README.md` describes the live area (`data-live`) for specs 018 and 019
  - Verify: `npm test` (`tap.test.ts`); `npm run site:e2e` (`touch.spec.ts`, phone profiles, an `<iframe>` live area
    added by `addInitScript`)
  - Files: `site/src/gestures.ts`, `site/src/live.ts`, `site/README.md`, `tests/unit/site/tap.test.ts`,
    `tests/site-e2e/touch.spec.ts`
- [x] **T8** Expand and Restore (R14, R15.b)
  - Acceptance: R14.a to R14.g, R15.b
  - Verify: `npm run site:e2e` (`expand.spec.ts`); `npm run site:e2e:all` (R14.g in Firefox and WebKit)
  - Files: `site/src/expand.ts`, `site/src/site.css`, `site/src/main.ts`, `tests/site-e2e/expand.spec.ts`
- [x] **T9** Requests and speed (R5, Go/no-go 2 and 3, the phone script)
  - Acceptance: R5.a; Go/no-go 2 in the e2e list of loaded files; Go/no-go 3 headless; `scripts/measure-phone.ts`
    fails a run when an action does not happen (shown with a wrong selector) and reads no geometry while it times
  - Verify: `npm run site:e2e` (`requests.spec.ts`, `speed.spec.ts`); `node scripts/measure-phone.ts --dry` against
    the preview in desktop Chromium (no phone needed)
  - Files: `tests/site-e2e/requests.spec.ts`, `tests/site-e2e/speed.spec.ts`, `scripts/measure-phone.ts`
- [ ] **T9b** Bar icons (D8, added 2026-12-14 by the owner's request)
  - Acceptance: grip, home, Expand and Restore are inline SVG on one pixel grid, in `currentColor`, crisp at pixel
    ratios 1, 2 and 2.625; the button names (`aria-label`) do not change; a press state shows within one frame; the
    Expand and Restore swap animates only without reduced motion; R17.c focus contrast still passes; Go/no-go 2 still
    passes
  - Verify: `npm run lint`; `npm run site:e2e`; screenshots of the bar at 100% and 200% in both themes and in Notes,
    old next to new, for the owner
  - Files: `site/build-page.ts`, `site/src/expand.ts`, `site/src/site.css`, `tests/site-e2e/icons.spec.ts`
- [ ] **T10** The live site is unchanged; docs (R19, R20)
  - Acceptance: R19.a; `npm test` and `npm run e2e` pass; `README.md` and `AGENTS.md` list the `site:*` commands
  - Verify: `npm run build` on `main` and on the branch, then a file-by-file SHA-256 compare of `dist/`;
    `npm run lint`, `npm test`, `npm run e2e`, `npm run site:e2e`, `npm run site:e2e:all`
  - Files: `README.md`, `AGENTS.md`, `docs/specs/README.md`
- [ ] **T11** Reviews and the owner preview (R10.e, R13, R14.h, R18, Go/no-go 1)
  - Acceptance: the reviews below are done and each finding has a disposition; the owner tries the preview on the
    desktop and the S22+; Go/no-go 1 passes in 3 runs; R10.e and R14.h observed; the owner's judgment of Expand
    and Restore recorded; after acceptance, R18.a
  - Verify: `npm run site:build && npm run site:preview`; `node scripts/measure-phone.ts` over USB (the owner
    connects the phone); minimap screenshots over `adb`
  - Files: `docs/review/spec-017-*.md`, `docs/mockups/` (R18), `docs/specs/017-new-sheet/build-T11.md`

## Required reviews

| Review | When | Output |
|---|---|---|
| `ponytail-review` of the whole diff (`AGENTS.md`) | After T10, before the Codex review | `docs/review/spec-017-ponytail-review.md` |
| Codex implementation review, two rounds at most (`codex` skill) | After T10, before the owner preview | `docs/review/spec-017-impl-review-codex.md` |
| `compare-vs-mock` against mock v0.8 and the live site, each difference with its reason (`AGENTS.md`) | Before the owner preview (T11) | `docs/review/spec-017-mock-vs-build.md` |
