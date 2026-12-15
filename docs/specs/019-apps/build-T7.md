# 019 T7 build report

| Provenance | Value |
| --- | --- |
| Builder | Codex, GPT-6 |
| Date | 2026-12-15 |
| Branch and base commit | `spec-019-apps` at `d2c4bf3` |
| Machine | Windows, PowerShell, Node v24.15.0 |

**Observed** — Static checks passed. **The offline Hard probe missed the 2 s deadline.** T7 stays unchecked.
**Unverified** — The lead's fresh build and Playwright results are pending (`tasks.md:3–12,38–40`).

## Changes and tests

**Observed** with `Get-Content` and `git diff`. Test paths start at `tests/site-e2e/`.

- `apps-all.spec.ts:27–302,319–521` checks direct pages, Done, swipes, rotation, live settings, Tab, Esc and two running apps.
  It checks each Close and both audio clocks. Only the sound steps need Web Audio. Only coarse pointers have covers.
- `apps-requests.spec.ts:36–255` checks each app in a fresh context, exact URLs, first use, storage and gzip response sizes.
  `requests.spec.ts` keeps the sheet's 27 KiB check.
- `apps-perf.spec.ts:16–223` prints five uncached tap-to-ready times and their median per app. The limit is 1,500 ms.
  The pan checks both documents for tasks over 50 ms, sheet layout reads, the Hard reply and its sprite position.
- `playwright.site.config.ts:15–19,49–75` serializes the performance tests and adds narrow Firefox and WebKit projects for T7.
  `app-steps.ts:80–209` and `fast-4g.ts:1–17` share the earlier menu, Worker, swipe and CDP steps.

## Commands and results

**Observed** — `git status --short --branch`, `git rev-parse --short HEAD` and `node --version` confirmed a clean start and the base.
I set `npm_config_offline=true` and `DPOS_EMAIL=tests/fixtures/sheet-content/email.json`.

- `npx.cmd tsc --noEmit`, a separate TypeScript check of the site config, targeted ESLint and Prettier, and `npm.cmd run lint` passed.
  `git diff --check` and `git diff --exit-code -- site src scripts tests/site-e2e/requests.spec.ts` passed. **Product fixes** — None.
- `node --input-type=module` checked the existing `dist-site/` files at gzip level 9.
  Notes used 15,365 bytes, Paint 20,200, Music 27,662, CastleSiege 25,252 and the Worker 5,135.
- Offline Chromium through a Node pipe checked direct and expanded widths at 1280, 761, 390 and 360 px.
  I checked Tab at 1280 and 390. At 761 and 390, CastleSiege paused in 18 ms while Music continued.

## Deviations and handoff

**Observed** — The probes served existing files from disk. Normal Chromium startup or execution failed in this sandbox.
Chromium 156 needed `--single-process --js-flags="--no-maglev --no-turbofan"`.
At 4× CPU, the 180 px pan recorded no sheet layout read or long task. The Hard reply was still missing at 2 s.
I observed it after about 4.2 s. An Easy control showed the sprite at 895 ms. The test still requires Hard within 2 s.

**Unverified** — I did not run esbuild, Vite, Vitest or Playwright. The disk sizes and probes cannot verify the three gates.
The lead runs `npm test`, `npm run site:build`, `npm run site:e2e:all` and `npm run e2e`.
Record all Start samples, response sizes and the Hard pan result before checking T7.

## Lead verification (Claude, 2026-12-15)

- **observed** Lint passes; unit 1,096 passed, 1 skipped; `site:e2e:all` 2,050 passed, 292 skipped, 0 failed.
- **observed** Go/no-go 2 (limit 1,500 ms, median of 5): CastleSiege 537 ms, Paint 571 ms, Notes 593 ms, Music 1,299 ms.
- **observed** Go/no-go 3: the Hard reply came 1,021 ms and was drawn 1,172 ms after the pan began; no task over 50 ms and no
  layout read by the sheet. The offline miss in the builder's sandbox was with the JavaScript optimizers off.
- **inferred** The CPU slowdown may not reach the bot Worker, so a real phone can show the move later. The phone check decides.
