# 019 T8 build report

| Provenance | Value |
|---|---|
| Builder | Claude (lead), Opus 5.5 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `ea0a26b` |
| Machine | Windows 11, Git Bash, Node v24.15.0 |

## Live site unchanged (R16)

- **observed** One clean temporary worktree, `npm run build` on local `main` (`f2acc10`) and then on `ea0a26b`, with the email
  fixture: 45 files each, all SHA-256 hashes equal.
- **observed** `origin/main` (`08bdf81`) is newer than local `main`. Outside `site/`, `tests/` and `docs/` they differ only in
  `playwright.site.config.ts` and the `site:build` line of `package.json`, so the result holds for `origin/main` (**derived**).
- **observed** `npm run e2e`: 458 passed, 2 failed, with other jobs running. Both failures are time limits of today's bot
  (`castlesiege-sheet-perf.spec.ts:265`). That file alone: 6 of 6 passed.

## Docs (R17)

`site/README.md`: the app pages, start, pause and Close, the messages, the corrected input rules, how to add an app.

Deviations: none.
Worked around: none.
Hindsight: compare with `origin/main`, not with local `main`.
