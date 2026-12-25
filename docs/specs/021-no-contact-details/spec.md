# 021: No email or phone number on the site, and the current resume

**Status:** Verified (live) 2026-12-24 (Worker `1f26a8e5`) · critiqued 2026-12-24 (Codex, 5 findings, all accepted) · **Owner approval:** 2026-12-24 ("Approve spec 021") ·
**Gates needed:** G-push and G-deploy (both given by the owner 2026-12-24, for this change).
**Related:** spec 015 R3 and R9 (the Email link, replaced here); specs 017 to 019 (the new site, not deployed); critique
[`spec-021-critique-codex.md`](../../review/spec-021-critique-codex.md).

## Why

Owner, 2026-12-24: "Eliminate my email and phone number from what you put up on the website", and make the site's
resume match the AI resume on this computer. Today the panel and `/resume` hold the address in two parts
(`data-u`, `data-d`), and a script joins them. The resume also shows it as text. **observed** (`curl`, 2026-12-24)

## Assumptions

1. No phone number is in tracked files, build output or git history. **observed** (pattern search, 2026-12-24)
2. `npm run deploy:live` builds and deploys the current site (`dist/`), not the new one (`dist-site/`). **observed**
   (`wrangler.jsonc`)
3. The insider notice with an Email link is not live: production has no write-ups. **observed** (`/p/insider` is 404)

## Requirements

| ID | Requirement | Acceptance | Label | Level |
|---|---|---|---|---|
| R1 | No page of either site holds the email address, its local part, a `mailto:` or `tel:` link, or a phone number. This also holds on a machine that has `content/private/email.local.json`. | Given that file, when either site is built, then no HTML or JSON file in the output has `data-mail`, `mailto:` or `tel:`, and the rendered text of `/` and `/resume` has no email address or phone number. New `@live` tests check `/` and `/resume` on rargu.dev. | [Prop] | unit, e2e, live |
| R2 | The panel shows three links: Resume across the full width, then GitHub and LinkedIn side by side. No empty cell. | At every size in `panel-trim.spec.ts` and `compact-panel-trim.spec.ts`, everything fits as in 015 R2, R4: exactly three links, Resume spans both columns, the lower two are equal. The new site gets the same check. Also with JavaScript off. | [Prop] | e2e |
| R3 | The build fails if the address **or its local part** is in the output. Today the check looks for the joined address only, so it passes with the split parts. | A build output with only the local part fails the check, on both sites and in the manual command. The link check of R1 runs also when the private file is missing. The release build is checked on this PC, where the file exists; the release stops if it is missing. | [Prop] | unit |
| R4 | The insider notice (not live) asks people to use LinkedIn for a correction or removal. | The notice has the LinkedIn link and no Email link. | [Prop] | e2e |
| R5 | `content/resume.md` matches `Resumes/Lanes/Rodrigo_Arguello_Resume_AI.pdf` (2026-12-12), without the email, the phone number and the home city (owner, 2026-12-24). | Each entry on `/resume` is in the source file, and the reverse. | [Prop] | preview, live |

## Approach

1. Delete `mailLink` and its uses (`scripts/sheet-content.ts`), the `{{email}}` token and its script tag
   (`scripts/build-resume-html.ts`, `content/resume.md`), and the link in `site/build-page.ts`.
2. Delete `src/sheet/email.ts`, `src/sheet/email-init.ts`, `site/src/email.ts`, their calls and their CSS.
3. Keep `scripts/email-parts.ts` and the local file: the leak check needs the address to look for. The check
   (`noEmailLeak`, `checkEmail`) always looks for the local part, which also finds
   the address. The fake test address (`tests/fixtures/sheet-content/email.json`, `DPOS_EMAIL`) is deleted: no page
   shows an address any more, and its local part `test` also occurs in normal code (`.test()`).
4. Update the tests that expect the link, also the `@live` one (`compact-sheet.spec.ts`). If it stays,
   `deploy:live` rolls back, as on 2026-12-11.
5. Update `README.md`, `content/README.md` and `content/contact.md`.

## Boundaries

- **Always:** lint, unit, e2e for both sites; `deploy:live`, which rolls back when a live check fails.
- **Ask first:** a rewrite of git history; the switch to the new site (spec 020).
- **Never:** write the address in the repo, a report or a log. Change the owner's own resume file.

## Not in this spec

- The address in old public commits and in commit author data on GitHub. This change does not remove it.
- Old copies in search engines, archives and earlier Worker versions.
- The switch-over (spec 020) with its phone gates.
