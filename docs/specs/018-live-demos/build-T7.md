# 018 T7: reviews and the owner preview

- Agent: Claude (Claude Code, desktop app), lead, 2026-12-14. Base commit `b1a8b86`, branch `spec-018-demos`.
  Machine: the owner's Windows 11 PC. Fixes by Astra (gpt-6.3-astra, two rounds) and the lead.

## Results

| Item | Result |
|---|---|
| `ponytail-review` | [Record](../../review/spec-018-ponytail-review.md): found no defects; superseded by the Codex review |
| Codex implementation review, 2 rounds | [Record](../../review/spec-018-impl-review-codex.md): every finding has a disposition |
| Fixes and checks | [build-T7-fixes.md](build-T7-fixes.md): the final `site:e2e:all` run had 947 passed, 0 failed (observed) |
| Whole-repo unit tests | `npx vitest run`: 68 files; 1,055 passed, 1 skipped (observed) |
| `compare-vs-mock` against today's site | [Record](../../review/spec-018-demos-vs-live.md): only the bar icons differ (accepted in 017) |
| Owner preview | Desktop, `npm run site:preview`: accepted 2026-12-14, see the spec's approval record |

**Unverified:** a real phone and real Safari. The phone preview and the S22+ run are gates of spec 020.

Deviations: the phone preview moved to spec 020 (owner). Worked around: none.
Hindsight: run `site:e2e:all` in every task. Firefox and WebKit first ran in T7 and showed 17 failures at once.

## Handoff

- Branch and head: `spec-018-demos`, the commit after `56108b4`
- Done: T1 to T7; checks above
- Not done: none failed
- Files touched: this report, `spec.md`, `tasks.md`, `docs/specs/README.md`, `docs/OWNER_QUESTIONS.md`
- Next step: merge into `main` (owner), then spec 019 (apps)
- Method: agent-skills (lead), spec-driven steps 6 and 7
