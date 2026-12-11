# Spec 016 critique (Codex)

- CLI: `codex exec` (on PATH, Windows), model `gpt-6.2-sol` (CLI default), effort high, sandbox read-only
  (`windows.sandbox="elevated"`), `--ephemeral`, `--ignore-user-config`
- Session id: 01a2663c-e58d-7e73-a4f5-31b40c069122 · tokens: 134,777 · date: 2026-12-11
- Input: `docs/specs/016-instacad-window/spec.md` (first draft) on branch `spec-016-instacad` from `main` at `b9b3ec8`,
  with the uncommitted R13 Windows fixes. The first implementation files appeared in the worktree during the run;
  Codex says it used them only to check risks.
- Prompt: `docs/specs/016-instacad-window/spec.md` and the files it names; findings by severity with path:line and
  a fix; "ready to build?" and "what did you not check?".

## Dispositions

All 10 checked against the files and in the browser by the lead (Claude, InstaCAD session, 2026-12-11).

| # | Finding | Disposition |
|---|---|---|
| 1 | Pending, refused and failed starts need explicit states | Accepted. `play()` runs in the press; "Playing" is said only on the `playing` event; a refused `play()` gives `▶ Resume`; an error on the video or on the last source gives `↻ Try again`; an error on the first source falls back. R6 amended. Unit tests and an e2e (MP4 404 → WebM plays). |
| 2 | Visibility, reduced motion and teardown can race | Accepted. A rule pause (out of view, hidden tab, another window expanded) goes on by itself; a visitor pause and a live reduced-motion change need a press. A `play()` result after unmount does nothing. R7 to R9 amended; unit tests (unmount then remount) and an e2e (Expand in both cases). |
| 3 | Expand can clip the controls | Accepted (derived: at 1280 px the 16:9 video is 704 px high). Expanded, the video takes the height left over (`instacad.css`). New R4.b; e2e checks the Run row and footer inside the expanded window. |
| 4 | The poster rule contradicts 005 R3 at wide views | Accepted (observed: at 1920 × 1080 the window is eligible at start). R5 amended: the poster may load at start when eligible; the video never before a press. e2e at 1280 × 800 and 1920 × 1080. |
| 5 | Navigation and panel checks | Partly. Measured h 572 and demoH 364 are in R3. The minimap draws every layout entry with no change (`main.ts` `createView`). New phone e2e (`compact-instacad.spec.ts`: card link, focus, tap on Run, no drag). The 015 panel-size and one-line checks run unchanged with six rows (full e2e). No separate clamping test: the card-link test checks the window is in view. |
| 6 | R13 misses `noTestModules()` | Accepted: `vite.config.ts` normalised too. The `check-no-email.ts` command-line check (`import.meta.url === file://…`) is Windows-only and is left as a follow-up (named in the ledger). |
| 7 | R12 misses lists of ids that are not counts | Accepted. The full e2e run found and fixed each (see the ledger and the task list). |
| 8 | No text equivalent of the clip | Accepted. A hidden paragraph (`#ic-desc`) describes the clip; the video has `aria-describedby="ic-cap ic-desc"`. One live region (`.ic-say`) for playing, paused and ended; the visible error line for errors. The clip has no audio, so no captions. |
| 9 | Codec claim unverified; 2 KiB delta | Accepted. Observed: Playwright 1.63's Chromium plays H.264 (`canPlayType` "probably", `currentTime` advances). Assumption 4 corrected; MP4 (the original) is first, WebM the fallback. Delta measured: shell 24.1 → 25.0 KiB gzip. |
| 10 | Chip and markup coverage | Accepted. The e2e asserts the five chip labels; 014's chip e2e checks every chip on the page in both themes. The two-line check (015 R6.b) runs with six windows. |

## Codex output (verbatim; local absolute link paths made repo-relative)

Spec 016 needs revisions before implementation can be verified. I used `git show HEAD` and `git grep` for the baseline. InstaCAD implementation files appeared in the worktree during the review, so I used them only to check concrete risks.

## High

1. **Playback needs explicit states for pending starts, rejected starts, and media errors.** **Observed** R6 defines five button states. The approach relies on media events and leaves `play()` rejection unspecified. A 404 for one source can also leave a usable fallback. **Fix** Call `play()` directly from the user’s press, with `muted` and `playsInline` already set. Announce “Playing” only when playback starts. Give policy rejection an explicit Resume action. Show Try again after source exhaustion or a fatal media error. Test first-source fallback, failure of both sources, retry, and replay from zero. [Spec 016 R6](/docs/specs/016-instacad-window/spec.md:54)

2. **Visibility, reduced motion, and teardown can race.** **Observed** 013 R6 treats an expanded InstaCAD as visible and hides playback when another window expands. R7 and R8 leave precedence unclear when reduced motion changes during buffering or a visibility pause. **Fix** Track playback intent separately from visibility. Resume at the same time only after an automatic visibility pause. A visitor pause or live switch to reduced motion must require another press. On unmount, invalidate pending `play()` results, abort listeners and the gesture claim, then clear the sources and call `load()` to reset selection. Test hiding during startup, both Expand cases, and unmount followed by remount. [Spec 016 R7–R9](/docs/specs/016-instacad-window/spec.md:55), [013 R6](/docs/specs/013-project-readme-window/spec.md:115), [visibility.ts](/src/sheet/demos/visibility.ts:95)

3. **Expand can clip the playback controls.** **Observed** Expand makes the window fill the viewport. The window clips overflow, and the draft video uses the full demo width at 16:9. **Derived** At 1280 px wide, the video alone needs about 704 px of height and exceeds the draft’s 360 px demo reservation. **Fix** In Expand, size the video to the space left after the header, controls, caption, and footer. Preserve 16:9 and test that Pause and Restore remain visible and keyboard reachable on desktop and in phone landscape. [Spec 016 R4](/docs/specs/016-instacad-window/spec.md:52), [readme.css](/src/sheet/readme.css:205), [instacad.css](/src/sheet/demos/instacad.css:13)

## Medium

4. **The poster rule contradicts the first-load rule.** **Observed** 005 R3 allows eligible assets to load at startup. 001 R22’s original asset restriction applied to 001, and the current guard budgets gzip JS and CSS. **Derived** At 1920 px wide and zoom 1, eligibility extends to sheet x=2880, which reaches InstaCAD at x=2400. **Fix** Require zero InstaCAD media with JavaScript off and zero video before a press at every viewport. Allow one poster request when eligibility or activation first occurs, including at wide startup. Test a small startup, wide startup, and eligibility before actual overlap. [Spec 016 R5](/docs/specs/016-instacad-window/spec.md:53), [005 R3](/docs/specs/005-wip-windows/spec.md:31), [visibility.ts](/src/sheet/demos/visibility.ts:35)

5. **The home slot fits. Navigation and panel acceptance need precise checks.** **Derived** The slot ends at x=2960 and at or above y=680. It clears Pentimento, Music, and the title block. The minimap already draws every layout entry. At the right edge, `panTo()` clamps the scroll, so exact centering can fail. **Fix** Record measured `h` and `demoH`. Test the ninth minimap rectangle and card navigation with clamping, focus, and no window movement. Add a `compact` test for phone tap and Tab order. Keep the six-row card within 150 × 396 px at 1440 × 900 and retain the 015 no-wrap and no-clipping checks. [Spec 016 R3](/docs/specs/016-instacad-window/spec.md:51), [view.ts](/src/sheet/view.ts:465), [panTo](/src/sheet/view.ts:513), [015 R2](/docs/specs/015-panel-trim/spec.md:75), [Playwright mobile selection](/playwright.config.ts:41)

6. **R13 misses a Windows build guard.** **Observed** `noTestModules()` checks for `tests/` after calling `relative()`. A local Node `win32.relative()` probe returned backslashes, so that check can silently miss a fixture in a production build. The two R13 files passed targeted Prettier and `git diff --check`. **Fix** Normalize the guard’s relative paths and test fixture rejection on Windows. Require build completion in R13.a and name any existing test failures separately. The standalone email scanner also has a Windows URL comparison issue. Track it separately from the build plugin. [Spec 016 R13.a](/docs/specs/016-instacad-window/spec.md:95), [vite.config.ts](/vite.config.ts:38), [check-no-email.ts](/scripts/check-no-email.ts:59)

7. **R12 misses assertions that encode the old inventory without counts.** **Observed** `git grep` found the expected project order and home table, reset poses, desktop Tab loop, phone Tab sequence, and blurb ID list. **Fix** Name these in the tasks alongside the Home-button and Quick tools counts. Add InstaCAD to the Expand and no-tabs checks. Update the current README, spec index, and ledger. Keep historical counts in archived specs, ledgers, and mock comparisons. [sheet.spec.ts](/tests/e2e/sheet.spec.ts:584), [sheet-card.spec.ts](/tests/e2e/sheet-card.spec.ts:115), [sheet-a11y.spec.ts](/tests/e2e/sheet-a11y.spec.ts:297), [compact-sheet.spec.ts](/tests/e2e/compact-sheet.spec.ts:725), [panel-trim.spec.ts](/tests/e2e/panel-trim.spec.ts:209), [sheet-windows.spec.ts](/tests/e2e/sheet-windows.spec.ts:516), [quick-tools.spec.ts](/tests/e2e/quick-tools.spec.ts:132), [sheet-content.test.ts](/tests/unit/sheet-content.test.ts:105)

8. **The caption identifies the recording but gives no equivalent for its visual content.** **Observed** `ffprobe` found one video stream and zero audio streams in each clip. **Fix** Give the video a short accessible name and provide a nearby text equivalent of the chat and key viewer actions. Audio captions are unnecessary for these silent assets. Use one persistent live region for playback and errors. Test Enter, Space, and touch, including focus after retry and whether a press starts a drag. [Spec 016 R4–R10](/docs/specs/016-instacad-window/spec.md:52)

## Low

9. **The codec claim and the 2 KiB budget need separate evidence.** **Observed** `ffprobe` identified H.264 and VP9. Both clips decoded locally with FFmpeg. Playwright browser decoding is **Unverified**. **Fix** Replace the categorical Chromium claim with a result for the pinned browser, OS, and channel. Keep both formats and verify actual playback and the selected `currentSrc`. Define the 2 KiB limit as a production shell gzip delta against the pre-change build. The guard’s aggregate output cannot establish that delta by itself. [Spec 016 assumptions](/docs/specs/016-instacad-window/spec.md:30), [R11.a](/docs/specs/016-instacad-window/spec.md:94)

10. **Chip contrast coverage is automatic. InstaCAD markup coverage is separate.** **Observed** The draft summary is 20 words by whitespace count. The 014 contrast test iterates the entire color table. **Fix** Record the approved `build123d` alias and pinned sources for MCP and Three.js. Assert all five labels and their rendered tints in both themes. MCP and Three.js can share a tint because both use black. Check the two-line summary with the clamp removed. [Spec 016 R1–R2](/docs/specs/016-instacad-window/spec.md:49), [014 R1–R5](/docs/specs/014-stack-chip-colours/spec.md:123), [InstaCAD content](/content/projects/instacad.md:1)

**Is it ready to build after the fixes?** Yes. The approved scope and home slot work. Amend the spec and tasks with the playback rules, expanded layout, and verification cases above.

**What did I not check?** Full lint, build, unit, and browser suites, rendered dimensions, assistive technology behavior, live range responses, upstream color sources, and the original owner brief. I made no file changes or network calls.