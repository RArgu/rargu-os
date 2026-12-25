# Spec 021: Codex critique

- Critic: Codex CLI 0.177.4, model gpt-6.1-sol, effort high, read-only sandbox (`windows.sandbox="elevated"`),
  2026-12-24, session 01a2aa9e-5bdf-7a10-aa57-e97fc83b9af8, 148,537 tokens. Input: the first draft of the spec (not
  committed), branch `spec-019-apps` at `d32fad0`. A first run without the sandbox setting could not read files and
  gave no findings.

## Output (verbatim, except that file links are relative)

**Medium**

1. **R1’s acceptance test misses plain-text contact details and other published content.**  
   **Observed:** [spec.md:24](../../docs/specs/021-no-contact-details/spec.md#L24) checks only three markers on the panel and resume. A read-only `node --input-type=module -` probe confirmed that Markdown preserves plain-text phones and `mailto:` links. Other publishing paths include metadata ([site-identity.ts:30](../../scripts/site-identity.ts#L30)) and case-study JSON ([p-pages.ts:125](../../scripts/p-pages.ts#L125)).  
   **Derived risk:** A phone number can pass every stated acceptance check.  
   **Fix:** Add negative tests for plain-text contact details, metadata, generated project pages, JSON and copied public assets. Check both source HTML and the rendered DOM. Add production-safe `@live` checks for `/` and `/resume`.

2. **The stronger scanner would break the new site’s fixture build.**  
   **Observed:** [playwright.site.config.ts:24](../../playwright.site.config.ts#L24) selects the fixture whose local part is `test`. [checkEmail:45](../../site/checks.ts#L45) reads that override. The read-only Node probe found this substring in three existing output files, including ordinary `.test()` code.  
   **Derived risk:** Implementing R3 as written prevents `site:e2e` from starting, even after removing every Email link.  
   **Fix:** Replace the fixture local part with a distinctive synthetic value. Preserve rejection tests and add a clean-build case containing `.test()`.

3. **R3 does not define verification when the private file is absent or overridden.**  
   **Observed:** Both guards return without checking when their selected file is missing: [check-no-email.ts:48](../../scripts/check-no-email.ts#L48), [checks.ts:46](../../site/checks.ts#L46). The new site’s fixture override also replaces the real address as the search value. Evidence: numbered `python -` reads.  
   **Derived risk:** A successful build does not establish R3 on a clean checkout. Fixture tests also cannot establish removal of the real address.  
   **Fix:** Define missing-file behavior explicitly. Require the real private values for release verification, and scan those values alongside fixture values during tests.

**Low**

4. **The manual scanner can still report a false `clean`.**  
   **Observed:** Positional paths receive only the joined-address check at [check-no-email.ts:86](../../scripts/check-no-email.ts#L86). Only tracked files receive the local-part check. Existing tests explicitly accept split parts ([check-no-email.test.ts:105](../../tests/unit/check-no-email.test.ts#L105)). Evidence: numbered `python -` reads.  
   **Derived risk:** The documented manual check can disagree with the strengthened build guard.  
   **Fix:** Apply the same address and local-part checks to positional paths. Update scanner tests as well as link tests.

5. **R2 needs layout coverage for the new site.**  
   **Observed:** Both stylesheets use two columns without a spanning rule: [sheet.css:478](../../src/sheet/sheet.css#L478), [site.css:728](../../site/src/site.css#L728). R2 names only current-site tests. Evidence: `python -` stylesheet and test searches.  
   **Derived effect:** Deleting Email alone leaves Resume beside GitHub and LinkedIn above an empty cell.  
   **Fix:** Require the Resume span in both stylesheets. Test exactly three links, Resume’s full width, equal lower columns and fit in both suites, including JavaScript disabled.

**Could not check:** Live responses, fresh builds, lint or test-suite results, actual browser layout after implementation, visual contact details inside images/video, or the external resume comparison. No files were modified and no network actions were taken.

## Dispositions

| # | Answer |
|---|---|
| 1 | Accepted. R1 covers all HTML and JSON output, the rendered text of both pages, and new `@live` tests. |
| 2 | Accepted. The fixture gets a distinctive local part. |
| 3 | Accepted. The link check does not need the private file; the release needs the file. |
| 4 | Accepted. The manual command uses the same check. |
| 5 | Accepted. R2 names the full-width Resume link and covers both sites. |
