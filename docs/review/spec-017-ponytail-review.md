# Spec 017: ponytail-review of the whole diff

Reviewer: Claude (lead), `ponytail-review` skill, 2026-12-14. Scope: `git diff main...spec-017-sheet` at `bc24d23`,
mainly `site/` (build-page, checks, the ten runtime modules, site.css), `scripts/capture-stills.ts`,
`scripts/measure-phone.ts`, `playwright.site.config.ts`, `tests/site-e2e/` and `tests/unit/site/`. Expand
(`expand.ts`), live areas (`live.ts`) and the phone script were also read in the T7 to T9 reviews. Load assumed:
one visitor in one tab on a static site, so no shared-state or concurrency concerns.

What this change does: it builds the new rargu.dev sheet in `site/`, beside the live site. The page is generated
at build time from the content files; at run time a small set of modules drives a camera (pan, zoom, glide), window
drag, a minimap, the panel, phone "tap to use" for future live demos, and Expand and Restore in the top layer.
The windows show still pictures. Tests cover each requirement in four Chromium sizes, plus Firefox and WebKit.

## Should fix

1. **A phone rotated while a window is expanded comes back to the wrong start view** (`site/src/main.ts:134-146`)
   - **What this is:** While the visitor has not moved the sheet, a resize puts the camera at the new start view.
   - **Problem:** The update is skipped while a window is expanded (`if (atStart && !sheet.expanded)`), and nothing
     repeats it after Restore. Observed: at 390 × 844, Expand, rotate to 844 × 390, Esc. The camera stays at the
     portrait start (`translate(-191.871px, 27.9456px) scale(0.577419)`); the landscape start is
     `translate(128.379px, -34.0032px) scale(0.580032)`, and a rotation without Expand does reach it.
   - **Fix:** Drop `&& !sheet.expanded` from that line. The expanded window is fixed in the top layer, so moving the
     camera under it is not visible, and R14.e ("the camera did not move") is about Restore with no resize. One
     condition removed; add the rotation case to `expand.spec.ts`.
   - **If we skip it:** After a rotation with a window expanded, the visitor sees the castle window off to one
     side until they press Reset page.

## Nice to have

2. **Unused email helpers** (`site/src/email.ts:6-9,15`)
   - **What this is:** The page shows the Email link from two hidden parts at start (R4).
   - **Problem:** `mailtoHref` is not used anywhere (`grep` over `site/` and `tests/`), and the build never writes
     `data-mail="show"`, so the `textContent` branch never runs.
   - **Fix:** Delete `mailtoHref` and the `show` line.
   - **If we skip it:** Six lines to read that do nothing.

3. **The size check walks the import graph by hand** (`site/checks.ts:21-92`)
   - **What this is:** Go/no-go 2 sums the gzip size of the JS and CSS that the page loads before the first input.
   - **Problem:** It parses the HTML with jsdom, the JS with the TypeScript compiler and the CSS with a style sheet,
     to find what Vite already knows. `tests/site-e2e/requests.spec.ts` also measures the same total from the real
     page loads.
   - **Fix:** Turn on `build.manifest` in `site/vite.config.ts` and sum the entry's `file`, `css` and `imports`
     from `dist-site/.vite/manifest.json`. About 40 fewer lines; the unit test changes with it.
   - **If we skip it:** It works; it is just more code than the job needs.

Verdict: fix 1 first.
Lean: -6 lines possible.

**Later (2026-12-14):** finding 3 is withdrawn. Codex (impl review round 1) showed that `build.manifest` adds
`.vite/manifest.json` to `dist-site/`, which R1.c forbids, and that a manifest cannot tell which imports run before
the first input. Findings 1 and 2 are accepted and go to the fix round.
Not checked: the feel on a real phone (T11) and real Safari.
