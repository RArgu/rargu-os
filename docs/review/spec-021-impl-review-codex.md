# Spec 021: Codex implementation review

- Critic: Codex CLI 0.177.4, model gpt-6.1-sol, effort high, read-only sandbox (`windows.sandbox="elevated"`),
  2026-12-24, session 01a2aab3-4d26-7ea2-b8b8-593a6d40a478. Input: the uncommitted change on `d32fad0`.

## Output (verbatim)

What this change does: Removes the Email links and address scripts from both sites. Resume spans both columns, with GitHub and LinkedIn below.

Evidence below comes from `git diff`, numbered `Get-Content` reads, and `Select-String` searches. No High finding is confirmed.

**Medium**

1. **The resume still publishes city names** — `content/resume.md:10`, `:17`, `:24`, `:57`, `:60`.
   
   **Observed:** Work and education entries retain city labels. `scripts/build-resume-html.ts:57` publishes their rendered text.
   
   **Derived:** The next current-site build violates the stated “no city” decision. This does not establish the owner’s current residence.
   
   **Fix:** Remove the city labels under the permitted contact-detail exclusions. Add a rendered-resume assertion for this requirement.

2. **Phone checks miss common international formats** — `tests/e2e/sheet-card.spec.ts:165`, `tests/site-e2e/page.spec.ts:236`, `scripts/check-no-email.ts:45`.
   
   **Observed:** The current-site assertion requires a `3-3-4` digit grouping. The new-site test has no plain-text phone assertion. The build scanner checks `tel:` links, not phone text.
   
   **Derived:** Synthetic text such as `+52 81 2345 6789` passes these checks, even in page metadata. No actual phone disclosure was observed.
   
   **Fix:** Share phone detection across both rendered checks. Cover international spacing and unseparated formats, including metadata and published JSON.

3. **The stronger guard scans stale output during an in-memory test build** — `scripts/check-no-email.ts:61`, `tests/unit/names.test.ts:21`.
   
   **Observed:** The names test uses `write: false`, but the guard scans disk `dist/`. A private-value search found the local part in existing `dist/index.html:27`.
   
   **Derived:** Before a fresh production build, this test rejects old output instead of checking its generated bundle. This failure was not executed.
   
   **Fix:** Validate the in-memory bundle, or make this test build into an isolated temporary directory before scanning it.

**Low**

4. **Layout coverage does not meet R2’s full matrix** — `tests/e2e/sheet.spec.ts:95`, `tests/site-e2e/page.spec.ts:228`, `playwright.site.config.ts:28`.
   
   **Observed:** Current-site JavaScript-off checks verify link count and visibility, but not geometry. New-site geometry runs at four configured sizes, omitting required cases such as `320 × 568` and `1280 × 500`.
   
   **Derived:** A narrow-screen or short-screen regression can escape the required acceptance checks. The spanning CSS itself appears consistent with R2.
   
   **Fix:** Run the shared geometry and fit assertions at the specified sizes, with JavaScript enabled and disabled.

5. **`--tracked` can falsely report a clean link scan** — `scripts/check-no-email.ts:84`, `:89`.
   
   **Observed:** Only positional paths enter `findLeaks`. Tracked files receive only the local-part scan, and only when the private file exists.
   
   **Derived:** With no private file, `--tracked` alone reports “clean (links only…)” without inspecting tracked files.
   
   **Fix:** Enumerate tracked files regardless of private-file availability. Pass them through the shared checker.

**Observed:** Searches found no remaining callers of the deleted address scripts or stale Email expectations that would directly trigger rollback. The private reader remains necessary for the leak guard.

**Verdict:** Fix findings 1–3 before release.

**Could not check:** Fresh builds, lint, tests, browser layout, live responses, rollback behavior, or contact details visible inside images/video. Resume/PDF equality was accepted from your completed comparison and was not repeated. No files were modified and no network actions were taken.

## Dispositions

| # | Answer |
|---|---|
| 1 | Rejected. The owner removed the home city from the contact line. Places of past jobs and schools are in the AI resume (R5). |
| 2 | Accepted. One shared text, metadata and link check for both sites (`tests/e2e/contact.ts`), with international and unseparated numbers. |
| 3 | Accepted. The guard skips in-memory builds. |
| 4 | Accepted. JavaScript-off geometry on the current site; 1280 × 500 and 320 × 568 on the new site. |
| 5 | Accepted. `--tracked` without the private file is an error. |
