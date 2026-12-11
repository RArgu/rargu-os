# Spec 016 implementation review (Codex)

- CLI: `codex exec` (on PATH, Windows), model `gpt-6.2-sol` (CLI default), effort high, sandbox read-only
  (`windows.sandbox="elevated"`), `--ephemeral`, `--ignore-user-config`
- Session id: 01a2664b-7ff5-7d13-a116-c49f58e761cc · tokens: 101,755 · date: 2026-12-11
- Input: `git diff main...HEAD` on branch `spec-016-instacad` at `7d3078d` (spec, content, window, demo, tests,
  Windows path fixes).

## Dispositions

All 8 checked against the files by the lead (Claude, InstaCAD session). All accepted and fixed in the commit after
`7d3078d`.

| # | Finding | Disposition |
|---|---|---|
| 1 | A pause by the rules during start rejects `play()`, which became Resume for good | Accepted (reproduced in a unit test with a `play()` that settles later). `instacad.ts` now keeps the visitor's wish (`want`) apart from the rules (`show`); the label comes from `want`, not from media events; a `play()` result that is not the latest attempt is ignored. Test: "leaving the view while it starts". |
| 2 | Reduced motion while the rules hold it lets it go on by itself | Accepted (reproduced). A live change to reduce clears `want` even when the video is already paused. Test: "reduced motion on while the rules hold it". |
| 3 | The status region omits load errors and keeps "Playing" through a rule pause | Accepted. The status region says "Paused" on every pause and the error text on an error. Test: "the status region says a rule pause and a load error". |
| 4 | Expanded in a short view, the Run row can be clipped | Accepted. Expanded, the video has a minimum height and the demo area scrolls when the window is too short. e2e: expanded at 1280 × 400 keeps the Run row inside the window. |
| 5 | The `\` to `/` change also changes POSIX file names with a backslash | Accepted. The four checks now split on `path.sep` (no change on macOS or Linux). |
| 6 | "Running untrusted model code" overstates the worker (model code runs with the user's permissions) | Accepted. The bullet is now "Keeping the server alive": the worker keeps a crash or hang from taking the server down. |
| 7 | The replay and reduced-motion e2e checks are weak | Accepted. Run again must advance the clock; the reduced-motion test presses Run with reduce on. |
| 8 | Tasks marked done before the ledger and this review exist | Accepted. Ledger `docs/ledger/2026-12-11-spec-016.md` and this file added; spec index updated. |

## Codex output (verbatim; local absolute link paths made repo-relative)

## High

1. **Leaving the view during startup can stop playback for good (R6–R7).** Observed in a read-only jsdom probe. If the clip leaves the view before `play()` settles, the visibility pause rejects that promise. The rejection changes the button to Resume and prevents automatic playback when the window returns. A rapid return can also leave Resume on a video whose `paused` property is already false. Track playback intent separately from visibility. Ignore results from superseded play attempts and check `video.paused` before applying a queued `pause` event. The current unit stub fires events synchronously and misses both cases. [instacad.ts:64](/src/sheet/demos/instacad.ts:64), [instacad.test.ts:30](/tests/unit/instacad.test.ts:30)

## Medium

2. **Reduced motion can allow an automatic restart (R7–R8).** Observed in the jsdom probe. Start playback, pan away, enable reduced motion, then return. The change handler skips the already-paused video, so it resumes without a press. Clear the pending resume when reduced motion turns on, even if visibility already paused the video. [instacad.ts:133](/src/sheet/demos/instacad.ts:133)

3. **The live region omits load errors and can retain “Playing” during a pause (R6–R7).** Observed in the DOM. A load error clears the live region and puts the message in the visual overlay. A visibility pause leaves the previous announcement in place. Update the persistent status region for both transitions, and keep `Try again` on the same button. [instacad.ts:42](/src/sheet/demos/instacad.ts:42), [instacad.ts:115](/src/sheet/demos/instacad.ts:115)

4. **Expand can clip the controls in a short viewport (R4).** Derived from the CSS. At 1280 × 200 CSS pixels, the fixed rows and padding exceed the window height even after the video shrinks. The window clips overflow, so a keyboard user can reach a control they cannot see. Allow the expanded window to scroll when its content exceeds the available height. Test the Run button and footer in a short viewport. [instacad.css:89](/src/sheet/demos/instacad.css:89), [sheet.css:182](/src/sheet/sheet.css:182)

## Low

5. **Windows path normalization changes how valid POSIX filenames are read (R13).** Observed in a Node path probe. The new `hasSheetPage` expression accepts `/repo/file\index.html` as the sheet entry. Preserve literal backslashes on POSIX and normalize Windows paths before matching. Add a regression case for each path form. [sheet-guard.ts:25](/scripts/sheet-guard.ts:25)

6. **The project copy overstates what the worker provides (R1).** Observed in the local InstaCAD README at `aa57cb3`. “Running untrusted model code” implies the worker makes unknown files safe to run, but model files execute with the user’s permissions. Describe the worker as isolating model crashes and hangs. [instacad.md:28](/content/projects/instacad.md:28), [InstaCAD README:129](InstaCAD repo: README.md:129)

7. **Two browser checks can pass without proving their stated behavior (R6, R8).** Observed in the tests. Replay checks the button label and a time below five seconds, which can both pass after a seek to zero with no playback. The reduced-motion test disables the preference before pressing Run. Require the replay clock to advance and press Run while reduced motion is active. [instacad.spec.ts:171](/tests/e2e/instacad.spec.ts:171), [instacad.spec.ts:219](/tests/e2e/instacad.spec.ts:219)

8. **The branch marks verification complete before the records are present (R12).** `git ls-files` showed no 016 ledger entry or implementation review. Add the ledger and review, then update the task status and spec index to reflect the results. [tasks.md:19](/docs/specs/016-instacad-window/tasks.md:19), [spec index:28](/docs/specs/README.md:28)

## What I could not check

The local `tsc --noEmit` passed. Vitest reached the runner with its native config loader, but the sandbox denied creation of its temporary directory before any test ran. Browser playback, screen-reader output, rendered layout, the production gzip budget, and live range responses remain **Unverified**. `ffprobe` confirmed both clips are silent and 16.8 seconds long. The MP4 matches the specified source commit, and the approved v0.8 mock hash matches.
