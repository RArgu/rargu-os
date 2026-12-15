# 018 tasks

Ordered by dependency. Check a box only after its verification has run.

**How each task runs.** The builder is the Codex model `gpt-6.3-astra` in write mode (`-s workspace-write`), one
task at a time, on branch `spec-018-demos`, from a clean `git status`. The builder writes the code, the tests and
`build-T<n>.md`. The lead (Claude) reads the whole diff, runs the task's Verify commands (the builder's sandbox cannot
run esbuild, Vitest, Vite or Playwright), and adds the results to the report before the box is checked. A task that
needs a new package, a budget raise, a visible change to a demo beyond R1, or a change to the live site's code stops
and asks the owner (spec Boundaries).

**Every report:** `build-T<n>.md` in the form of `spec-driven` step 5: a provenance header, the changes with
`path:line`, the commands and results, the three lines `Deviations:`, `Worked around:`, `Hindsight:`, and the
`## Handoff` block last.

**Reference tests.** Each ported e2e case names the old test it follows (`tests/e2e/castlewars.spec.ts`,
`pentimento*`, `crawler*`, `insider.spec.ts`, `instacad.spec.ts`).

- [x] **T1** Demo frame: markup, load when near, run when seen, retry (R1 markup, R3, R4 rule, R6 rule, R8, R9
  focus part)
  - Acceptance: the demo markup of the five windows ported into `site/build-page.ts` (still first); one module
    `site/src/demos/index.ts` with the Near and Seen rule from data, the load after `load` with `import()`, ready and
    still swap, error and Retry with fresh URLs and CSS reload, the popover `toggle`, `visibilitychange`; a test demo
    registered only in the tests proves R3.a to R3.c, R4.a, R6.a and R9.a. No real demo yet. Initial size checked.
  - Verify: `npm run lint`; `npm test`; `npm run site:build`; `npm run site:e2e` (`demos-frame.spec.ts`)
  - Files: `site/build-page.ts`, `site/src/demos/index.ts`, `site/src/main.ts`, `site/src/site.css`,
    `tests/site-e2e/demos-frame.spec.ts`
- [x] **T2** Castle Wars: frames and demo (R1, R2, R4, R5, R7 for Castle Wars)
  - Acceptance: R2.a (each bad-file case); the checked-in frame module and its compare in `site:build`; the art in
    `site/art/castlewars/` and `site/public/castlewars/`; the demo ported with no `src/` import and no `ownPresses`;
    the old Castle Wars e2e cases ported, including the failed image with Retry
  - Verify: `npm test` (frame validation); `npm run site:build`; `npm run site:e2e` (`castlewars.spec.ts`)
  - Files: `scripts/` frame generator (new, site-only), `site/src/demos/castlewars*.ts|css`, `site/art/`,
    `site/public/castlewars/`, `tests/unit/site/castlewars-frames.test.ts`, `tests/site-e2e/castlewars.spec.ts`
- [x] **T3** Pentimento and Crawler (R1, R4 with Pentimento's `show`, R5, R7)
  - Acceptance: Pentimento pauses and resumes mid-line and reads no layout on a tick; its CSS animation has a local
    reduced-motion rule; Crawler streams only when seen; the old cases ported
  - Verify: `npm run site:e2e` (`pentimento.spec.ts`, `crawler.spec.ts`)
  - Files: `site/src/demos/pentimento.*`, `site/src/demos/crawler*`, `site/src/demos/demos.css`, the two specs
- [ ] **T4** Insider and InstaCAD (R1, R4 with cached sizes and colors, R5 mouse case, R6 expanded sizes, R7, R8 media)
  - Acceptance: Insider reads its canvas size and colors only on mount, resize and theme change; Replay mouse case of
    R5.a; InstaCAD poster when near, video only on Run, reduced-motion pause and Resume, expanded layout with
    `[popover]`; media in `site/public/`; the old cases ported
  - Verify: `npm run site:e2e` (`insider.spec.ts`, `instacad.spec.ts`)
  - Files: `site/src/demos/insider*`, `site/src/demos/instacad.*`, `site/public/media/`, the two specs
- [ ] **T5** All demos together: touch, keyboard, requests, perf (R5, R8, R9, Go/no-go 1 to 3)
  - Acceptance: R5.a, R5.b, R8.a (pre-input JS and CSS ≤ 27 KiB with the near demos), R9.a with each real demo;
    017's requests and speed tests updated; the perf test of Go/no-go 3 with dropped frames and paint time recorded
  - Verify: `npm run site:e2e`; `npm run site:e2e:all`
  - Files: `tests/site-e2e/requests.spec.ts`, `speed.spec.ts`, `demos-touch.spec.ts`, `demos-perf.spec.ts`
- [ ] **T6** Live site unchanged, docs (R10, R11)
  - Acceptance: R10.a; `site/README.md` demo section; the 018 row
  - Verify: `npm run build` on `main` and the branch in clean worktrees, SHA-256 compare; `npm test`; `npm run e2e`
  - Files: `site/README.md`, `docs/specs/README.md`
- [ ] **T7** Reviews and the owner preview (R1.a, R5 feel)
  - Acceptance: the reviews below done, each finding with a disposition; `compare-vs-mock` of each demo window
    against a local build of today's site, each difference listed; the owner tries the preview on the desktop and a
    phone and accepts or rejects each difference
  - Verify: `npm run site:build && npm run site:preview`
  - Files: `docs/review/spec-018-*.md`, `docs/specs/018-live-demos/build-T7.md`

## Required reviews

| Review | When | Output |
|---|---|---|
| `ponytail-review` of the whole diff | Before T7's preview | `docs/review/spec-018-ponytail-review.md` |
| Codex implementation review (two rounds at most) | Before T7's preview | `docs/review/spec-018-impl-review-codex.md` |
| `compare-vs-mock` against today's site, each demo window | Before the owner preview (T7) | `docs/review/spec-018-demos-vs-live.md` |
