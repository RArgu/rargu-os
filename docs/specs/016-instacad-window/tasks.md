# 016 tasks

Ordered by dependency. Check a box only after its verification has run.

- [x] **T1** Windows build: `/` paths in the four checks (R13)
  - Acceptance: R13.a
  - Verify: `npm run build` and `npm test` start on Windows; `tests/unit/sheet-guard.test.ts`, `host-css.test.ts` pass
  - Files: `scripts/sheet-guard.ts`, `scripts/host-css.ts`, `vite.config.ts`
- [x] **T2** Content and chips (R1, R2)
  - Acceptance: R1.a, R2.a
  - Verify: `npm test` (summary words, stack colours, sheet content)
  - Files: `content/projects/instacad.md`, `content/stack-colours.json`
- [x] **T3** Window, demo and media (R3 to R11)
  - Acceptance: R3.a, R3.b, R4.a, R4.b, R5.a, R6.a, R6.b, R7.a, R8.a, R9.a, R10.a, R11.a
  - Verify: `npm test` (`instacad.test.ts`), `npm run e2e` (`instacad.spec.ts`, `compact-instacad.spec.ts`), the
    guard line of `npm run build`
  - Files: `src/sheet/layout.ts`, `scripts/sheet-content.ts`, `src/sheet/main.ts`, `src/sheet/demos/instacad.ts`,
    `src/sheet/demos/instacad.css`, `public/sheet/instacad-*`
- [x] **T4** Counts, id lists, docs (R12)
  - Verify: `npm run lint`, `npm test`, `npm run e2e`
  - Files: `tests/unit/sheet-content.test.ts`, `tests/e2e/sheet.spec.ts`, `sheet-windows.spec.ts`,
    `quick-tools.spec.ts`, `compact-sheet.spec.ts`, `panel-trim.spec.ts`, `readme-expand.spec.ts` and the others the
    full run named (ledger); `README.md`, `docs/specs/README.md`, the ledger
- [x] **T5** Mock comparison (R14) and the Codex implementation review
  - Verify: `docs/review/spec-016-mock-vs-build.md`, `docs/review/spec-016-impl-review-codex.md` (8 findings, all
    fixed), `docs/ledger/2026-12-11-spec-016.md`
