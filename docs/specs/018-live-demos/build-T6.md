# 018 T6: live site unchanged, docs

- Agent: Claude (Claude Code, desktop app), lead, 2026-12-14. Base commit `b979ea2`, branch `spec-018-demos`.
  Machine: the owner's Windows 11 PC.

## Changes

- `site/README.md`: new section "Demos (spec 018)": where the demos live, when they load and run, how to add one,
  how to regenerate the Castle Wars frames (R11).
- `docs/specs/README.md`: the 018 row (status set at T7).

## Commands and results (observed)

| Check | Command | Result |
|---|---|---|
| R10.a live site unchanged | `git worktree add` of `origin/main` and `HEAD` in the scratchpad, `npm ci`, `npm run build` (fixture email) in each, `sha256sum` of every file in `dist/`, `diff` | Identical: 45 files, same names and hashes |
| Unit, whole repo | `npx vitest run` | 68 files; 1,051 passed, 1 skipped |
| Live site e2e | `npm run e2e` | 455 passed, 5 failed: `castlesiege-sheet-perf.spec.ts:265` (×2), `:331`, `:494` and `readme-expand.spec.ts:164`, all timing tests. Rerun alone: 7 of 7 passed. The live `dist/` is identical to `main`, so 018 cannot cause them; **inferred** load from the parallel run (the same tests failed under load in 017 T11) |

Deviations: none. Worked around: none. Hindsight: same.

## Handoff

- Branch and head: `spec-018-demos`, the commit after `b979ea2`
- Done: R10.a, `npx vitest run`, `npm run e2e` (timing failures rerun alone and passed), README section
- Not done: none failed
- Files touched: `site/README.md`, `docs/specs/018-live-demos/build-T6.md`, `docs/specs/018-live-demos/tasks.md`
- Next step: T7: `ponytail-review`, Codex implementation review, `compare-vs-mock` against today's site, owner preview
- Method: agent-skills (lead), spec-driven step 5
