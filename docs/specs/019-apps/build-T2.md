# 019 T2 build report

| Provenance | Value |
| --- | --- |
| Builder | Codex, GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `1779f7d` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, ESLint, Prettier and offline jsdom checks passed. The changes are uncommitted.
**Unverified** — T2 stays unchecked until the lead runs the build and test suites (`tasks.md:3-12,19-23`).

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff`. Paths in the first table start at `site/`.

| Part | Change |
| --- | --- |
| R3 | `app-entries.ts:1-5` lists Notes. Vite and the page use that list (`vite.config.ts:23`, `build-page.ts:274,298`). Only script adds Start. |
| R3, R4 | `src/apps.ts:10-134` handles Start, Quick tools, the still, the 15 s limit and a new frame URL on retry. Camera moves cancel pending focus (`src/main.ts:153-160`). `src/site.css:235-244,435-494,565-571` keeps the still in place and limits long names. |
| R5 | `src/messages.ts:1-29` defines both directions. `src/apps.ts:39-48,114-150` and `apps/host/page.ts:16-20,87-126,164-174` check the partner and origin. The host blocks early focus and reports missing styles. |
| Seen | `src/visibility.ts:5-41` handles overlap, tab visibility and the open popover. Demos keep their Near rule (`src/demos/index.ts:118-137`). Each ready app gets the current value and each change. The host stores it in `data-seen`. |
| R7 | `apps/notes/main.ts:378-392` reports a successful Close save. `apps/host/files.ts:78-84,109` keeps the last name and bytes. `apps/host/page.ts:102-111` ends the app. `src/apps.ts:72-81,137-157` owns the link and releases its URL. |

**Observed** — The following tests are written. They have not run.

| File in `tests/` | Cases |
| --- | --- |
| `site-e2e/apps-frame.spec.ts:40-212` | R3.a–c, no JavaScript, held script, two presses, Enter, Space, focus changes, Quick tools and Reset with work. |
| `site-e2e/apps-frame.spec.ts:214-393` | R4.a without Music, R5.a on both sides, a routed test app, a late message and Seen changes. The timeout uses the Playwright clock. |
| `site-e2e/apps-frame.spec.ts:395-519` | R5.b and R7.a for Notes, including both cancellations, blocked automatic download, link bytes, URL release and a prior Save. |
| `unit/site/messages.test.ts:4-38` | Sender, origin, message type and malformed payloads. |
| `site-e2e/panel.spec.ts:43-51`, `site-e2e/requests.spec.ts:18-31,63-102,248-251` | A built Quick tool gets frame focus. The audit separates the two pages' hashed assets and keeps the 27 KiB check. |

## Commands and results

**Observed** — I set `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json` for project checks.

- `git branch --show-current`, `git rev-parse --short HEAD`, `git status --short` with the private path excluded, and `node --version` confirmed the base and a clean start. Git warned about the global ignore file.
- `npx.cmd tsc --noEmit` passed after fixes to the message input type and the Reset test.
- `npx.cmd prettier --write` on the changed code and tests, then `npm.cmd run lint`, passed. Lint runs ESLint and Prettier (`package.json:21`).
- `node --input-type=module` with TypeScript and jsdom passed the sheet and Notes checks. These covered retry, focus cancellation, messages, Seen, title, Close choices, saved bytes, termination and failed startup. I simulated message delivery, timers, dialogs and downloads.
- `git diff --check -- site tests` and `git diff --exit-code -- src scripts` passed.

## Deviations and workarounds

**Observed** — ESLint rejected the host's direct type import from `../../src/messages.ts`.
`site/app-entries.ts:4-5` re-exports the types. The lint rule stays intact.
The sheet checks the host's start marker on iframe load because a 404 can also fire load (`site/src/apps.ts:89-99`).

## Hindsight and handoff

**Derived** — A previous Save cannot prove that the visitor chose Save at Close.
Paint and Music should pass the same Close flag as Notes (`site/apps/host/os.d.ts:86-89`, `site/apps/notes/main.ts:385-390`).
Music can mark its grid with `data-app-focus` as Notes does for Text (`site/apps/notes/main.ts:40`).

**Unverified** — I did not run esbuild, Vite, Vitest, Playwright or a visual comparison.
The lead runs `npm test`, `npm run site:build` and `npm run site:e2e:all`.
Check native focus, retry, downloads and the actual pre-input size. T3 owns gestures, phone covers, app keys and Expand.
I did not run `npm run e2e`. No live site code changed.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint passes; unit tests: 1,092 passed, 1 skipped.
- **observed** `site:e2e:all`: 1,165 passed, 232 skipped, 7 failed. Causes: (a) four times, the request test took a
  font answer 304 for a failure; it now accepts 200 or 304; (b) two Firefox cases: Firefox runs an init script while the
  iframe is still `about:blank`, so the tests now check the address on use; (c) Castle Wars `R3 one failed sheet` at
  390 px timed out once under load; it passes 15 of 15 alone.
- **observed** After the fixes, `apps-frame` and `requests` pass in all browsers (118 passed, 2 skipped). No product code
  changed. JS and CSS before the first input: at most 22,314 bytes gzip (limit 27 KiB).
