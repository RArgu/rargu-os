# 019 tasks

Ordered by dependency. Check a box only after its verification has run.

**How each task runs.** As in 018: the builder is the Codex model `gpt-6.3-astra` in write mode, one task at a time, on
branch `spec-019-apps`, from a clean `git status`. It writes the code, the tests and `build-T<n>.md`. The lead (Claude)
reads the whole diff, runs the Verify commands (the builder's sandbox cannot run esbuild, Vitest, Vite or Playwright)
and adds the results to the report before the box is checked. A task that needs a new package, a budget raise, a visible
change beyond the spec, or a change under `src/` stops and asks the owner.

**Every task** also runs `npm run lint`, `npm test`, `npm run site:build`, `npm run site:e2e:all` (three browsers) and
the old `npm run e2e` when shared files changed. **Every report** has the form of `spec-driven` step 5.

- [x] **T1** Page host and the Notes page (R1, R12, R14; R2 for Notes)
  - Acceptance: the list of OS members and DOM helpers the apps use (assumption 2); `/apps/notes/` runs Notes directly
    with the new host: native dialogs, menu row, shortcuts, memory files, download with a link, theme and motion;
    menus open inside the top dialog; `site/checks.ts` fails an app page over 45 KiB; R12.a for Notes
  - Files: `site/apps/host/*`, `site/apps/ui/*`, `site/apps/lib/*`, `site/apps/notes/*`, `site/vite.config.ts`,
    `site/checks.ts`, `tests/unit/site/app-host.test.ts`, `tests/site-e2e/notes.spec.ts`
- [ ] **T2** The sheet side: Start, loading, error, Close, messages (R3, R4, R5, R7, the `seen` rule)
  - Acceptance: R3.a to R3.c, R4.a, R5.a, R5.b, R7.a with Notes and a test app; one Seen rule shared with the demos;
    the pre-input size stays at most 27 KiB
  - Files: `site/src/apps.ts`, `site/src/messages.ts`, `site/src/demos/index.ts`, `site/src/main.ts`,
    `site/build-page.ts`, `site/src/site.css`, `tests/site-e2e/apps-frame.spec.ts`
- [ ] **T3** Pointer, keyboard, phone, Expand (R8, R9, R10, R11)
  - Acceptance: R8.a (without Paint), R8.b, R9.a, R10.a, R11.a with Notes and a test app
  - Files: `site/src/live.ts`, `site/src/expand.ts`, `site/src/gestures.ts`, `site/src/apps.ts`, `site/apps/host/*`,
    `tests/site-e2e/apps-input.spec.ts`
- [ ] **T4** Paint (R2, R8 and R12 for Paint)
  - Acceptance: the Paint cases of R2.b with the two-finger pan, R7.a, R8.a, R12.a
  - Files: `site/apps/paint/*`, `tests/site-e2e/paint.spec.ts`
- [ ] **T5** Music and the pause (R2 for Music, R6)
  - Acceptance: the Music cases of R2.b, R4.a (demo song), R6.a, R7.a, WAV limit 90 s
  - Files: `site/apps/music/*`, `site/apps/host/*`, `tests/site-e2e/music.spec.ts`
- [ ] **T6** CastleSiege with the bot Worker and Close (R2, R6, R7, R13 for CastleSiege)
  - Acceptance: R2.c, R6.a (theme, victory, animation), R7.a, R12.a (level menu), R13.a, no rules items
  - Files: `site/apps/castlesiege/*`, `tests/unit/site/bot-worker.test.ts`, `tests/site-e2e/castlesiege.spec.ts`
- [ ] **T7** All apps together (R3.a, R9, R10, R11, R15, Go/no-go 1 to 3)
  - Acceptance: R15.a; the input, phone and Expand cases with each real app; the size, start-time and pan measurements
  - Files: `tests/site-e2e/requests.spec.ts`, `apps-all.spec.ts`, `apps-perf.spec.ts`
- [ ] **T8** Live site unchanged, docs (R16, R17)
  - Acceptance: R16.a; `site/README.md`; the index row
  - Files: `site/README.md`, `docs/specs/README.md`
- [ ] **T9** Reviews and the owner preview (R2.a, R10 feel)
  - Acceptance: the reviews below, each finding with a disposition; the owner tries the preview
  - Files: `docs/review/spec-019-*.md`, `docs/specs/019-apps/build-T9.md`

## Required reviews

| Review | When | Output |
|---|---|---|
| `ponytail-review` of the whole diff | Before T9's preview | `docs/review/spec-019-ponytail-review.md` |
| Codex implementation review (two rounds at most) | Before T9's preview | `docs/review/spec-019-impl-review-codex.md` |
| `compare-vs-mock` against today's site, each app window | Before the owner preview (T9) | `docs/review/spec-019-apps-vs-live.md` |
