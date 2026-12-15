# Spec 019: Codex implementation review

| Provenance | Value |
|---|---|
| Critic | Codex CLI, `gpt-6.2-sol`, effort high, `-s read-only`, `--ephemeral` |
| Session, tokens | `01a27929-ba73-7083-97ae-3038a398217a`, 185,296 |
| Date, range | 2026-12-15, `08bdf81..ea0a26b` |
| Note | A first try (session `01a27928-b175-7952-8284-43ccfbbe622c`) could not start a shell and read nothing. It does not count as a round |

## Dispositions, round 1 (Claude, 2026-12-15; each finding checked in the code)

Each accepted finding except 4 has a test. Each test was run on the old code at 1280 and 390 px (9: 390 and 360) and failed there.

| # | Disposition | What was done |
|---|---|---|
| 1 | Accepted (also in today's site, which stays as it is) | Paint: a `version` per edit. A Save clears the mark only if nothing changed; Close, New and Open then wait |
| 2 | Accepted | Music: the first edit makes the late demo stale and enables Play |
| 3 | Accepted | Paint: an Open whose picture changed during the decode is dropped |
| 4 | Accepted, **no test** | The host reads the saved file when Close is accepted, not in the timer |
| 5 | Partly | The controls behind Instruments are `inert`. Not a native dialog: that changes its look. The menu row stays usable, as today |
| 6 | Accepted | A window drag cancels the pending focus |
| 7 | Deferred to 020 | It needs an error answer that the browser caches. The new site has no cache headers before 020. **020 must check that `/assets/*: immutable` does not apply to errors** |
| 8 | Accepted | The sheet cancels the wheel over an app during a drag and does nothing else with it |
| 9 | Accepted | The start area has no width limit. Chromium's touch correction hid the gap in a tap test |
| 10 | Partly | Active item, disabled items and submenus are exposed. **Open:** checked items; that needs the role `menuitemcheckbox` and a change to what the ported menu tests select |
| 11 | Accepted | Hot-seat ends an idle Worker |

## Dispositions, round 2 (Claude, 2026-12-15; the last round)

Range `ea0a26b..0f5092e`, session `01a27948-c7c8-7fe0-8209-1ebe9947e30c`, 103,362 tokens. Each fix has a test that failed on
`0f5092e` at 1280 and 390 px. **Codex has not seen these fixes** (two rounds at most).

| # | Disposition | What was done |
|---|---|---|
| 1 | Accepted | Paint: moving or clearing a piece that is already cut counts as an edit |
| 2 | Accepted | Paint: one Save at a time, in order |
| 3 | Accepted | Paint: the version is taken before the file picker; only the last Open counts |
| 4 | Partly | Paint: only the Save chosen in the Close question leaves a link. Music and Notes write at once, so they have no such wait. The host still reads the last written file; a WAV export between two steps of one Save is not excluded (**inferred:** not reachable by hand) |
| 5 | Accepted | A press on a title bar cancels the pending focus |
| 6 | Accepted | One rule for wheel and WebKit gestures: the sheet cancels them while any of its gestures runs, also on the minimap |
| 404 note | Accepted | Round 1 finding 7 can also happen without cache headers (RFC 9110 § 15.5.5). It stays a check for 020, where the server is known |

## Round 1, verbatim

Hold the preview for the data-loss findings. I reviewed `08bdf81..ea0a26b` with `git diff` and compared the affected behavior with the original apps. `git ls-tree` showed that all 11 CastleSiege engine and AI files match their originals. The T7 report records 2,050 browser tests passed. The cases below come from source review and three in-memory checks with controlled timing. [T7 build report](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/019-apps/build-T7.md:49)

## High

1. **Paint can mark unsaved pixels as saved.** **Observed.** Save waits for PNG encoding, then clears `dirty` unconditionally. An in-memory check confirmed that it clears the flag when the encoder returns an older image. The original Paint has the same sequence. **Derived case.** Start Save, draw another stroke while encoding is pending, then close. The PNG lacks the stroke and Close skips the prompt. **Fix.** Clear `dirty` only if the picture still matches the saved revision. If more edits exist, keep Close, New, or Open pending. Test with `toBlob` held. [Paint encoder](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:875) · [Paint Save](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:930) · [Original Save](C:/Users/rodri/Documents/Projects/rargu-os/src/apps/paint/main.ts:1095)

2. **Music can erase edits while the direct page loads its demo.** **Observed.** The editor accepts notes before the demo arrives. Only New and Open change `choices`. An in-memory check confirmed that the late demo calls `reset`, which clears the edits and undo history. **Derived case.** Hold the demo request on `/apps/music/`, enter a note, then release the request. The note disappears. **Fix.** Invalidate the pending demo on the first edit and enable Play for the visitor’s song. Add this case to the held-demo tests, which cover New and Open. [Music edit](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/main.ts:181) · [Music startup](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/main.ts:466) · [Held-demo tests](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/music.spec.ts:212)

3. **An older Paint Open can replace a newer picture and its edits.** **Observed.** Open checks for unsaved work before the picker. After asynchronous image decoding, `load` replaces the picture and clears its history without checking whether Open still owns the result. **Derived case.** Hold the decode of PNG A, open PNG B, then draw on B. Release A’s decode and Paint replaces B without a prompt. **Fix.** Commit an Open result only if it is the latest Open and the picture has stayed at the revision the visitor agreed to replace. Test with the first decode held. [Paint Open](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:959) · [Decode and replace](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:891) · [History reset](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:414)

## Medium

4. **Save on Close can leave a Download link for a different file.** **Observed.** Every document write replaces `lastSave`. Close reads it in a later timer. An in-memory check confirmed that a write between those steps changes the file sent to the sheet. **Derived case.** Start a WAV export, then choose Save on Close for a dirty song. If the export finishes before the Close timer and the browser blocks the automatic download, the sheet offers the WAV instead of the `.trk`. **Fix.** Pass the file from the successful Close save into the `closed` message. Test with the export held until Close is accepted. [Save record](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/files.ts:78) · [Close timer at HEAD](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/page.ts:114) · [WAV export](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/main.ts:579)

5. **The Music Instruments panel lets focus reach controls behind it.** **Observed.** Instruments uses an absolute overlay. Its key handler stops propagation, but leaves Tab’s default action in place. The host blocks shortcuts only for an open native dialog. **Derived case.** Open Instruments and press Shift+Tab from Done. Focus can move to controls under the overlay. Escape from one of those controls can leave the app while Instruments stays open. **Fix.** Use the existing native dialog host for Instruments. Keep Done and return focus to the grid. Test both Tab directions and Escape. [Instruments panel](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/parts.ts:430) · [Shortcut guard](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/menubar.ts:10)

6. **A pending Start can take focus after the visitor drags another window.** **Observed.** Pending focus clears on `focusin`, window blur, or camera movement. A window drag away from the edges prevents pointer focus and changes only the window position. **Derived case.** Hold the Notes script, drag another window by its title bar, then release the script. Notes still takes focus when it becomes ready. **Fix.** Cancel pending app focus when a sheet drag starts. Add this case to the held-script tests. [Pending focus](C:/Users/rodri/Documents/Projects/rargu-os/site/src/apps.ts:12) · [Ready handler](C:/Users/rodri/Documents/Projects/rargu-os/site/src/apps.ts:142) · [Window drag](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:120) · [Focus tests](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/apps-frame.spec.ts:163)

7. **Try again can reuse a cached script or stylesheet failure.** **Observed.** Retry changes the iframe document URL. Its script and stylesheet URLs stay the same. The retry tests inject one failure and do not exercise a cacheable asset failure. **Derived case.** Serve an app stylesheet with a cacheable 404, restore the file, and press Try again before the cached response expires. The new frame can receive the same 404. **Fix.** Revalidate app startup assets on retry, or give the failed asset a fresh URL. [Retry URL](C:/Users/rodri/Documents/Projects/rargu-os/site/src/apps.ts:98) · [Retry tests](C:/Users/rodri/Documents/Projects/rargu-os/tests/site-e2e/apps-frame.spec.ts:217)

8. **Ctrl or Command + wheel can reach browser zoom during a sheet drag.** **Observed.** The sheet disables iframe pointer events during a drag. A wheel event over the exposed app area then reaches the sheet handler, which returns from `inApp(e)` before calling `preventDefault()`. **Derived case.** Drag a title bar across running Paint and scroll with Ctrl held. The browser can apply its own zoom while the drag is active. **Fix.** Cancel modified wheel events over an app area while a sheet gesture owns input. Keep the current drag as the only gesture. [Iframe pointer rule](C:/Users/rodri/Documents/Projects/rargu-os/site/src/site.css:145) · [Sheet wheel handler](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:222)

9. **The phone Start target leaves gaps along the still’s edges.** **Observed.** The Start hit area fills `.app-state`, which keeps a maximum width of `100% - 24px`. **Derived case.** Tap 5 CSS pixels inside the left edge of the still at 100% zoom. The tap misses Start. **Fix.** Remove the width cap for the full-still Start state. Keep it for loading and error messages. Test a tap near an edge. [Start target CSS](C:/Users/rodri/Documents/Projects/rargu-os/site/src/site.css:474)

## Low

10. **Menu arrow navigation exposes no active item to assistive technology.** **Observed.** Focus stays on the menu container. Arrow keys change a CSS class, and the menu sets neither `aria-activedescendant` nor the items’ checked and disabled states. **Derived case.** Open Options → Music with a screen reader. Moving to Music changes the visible highlight, but the accessibility tree exposes neither the active item nor whether Music is on. **Fix.** Assign item IDs, update `aria-activedescendant`, and expose checked and disabled states on their items. [Menu selection](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/ui/menu.ts:80) · [Menu item markup](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/ui/menu.ts:132)

11. **Hot-seat can retain an idle bot Worker for the rest of the session.** **Observed.** CastleSiege keeps the Worker after a reply and terminates it on a mode change only while `thinking` is true. **Derived case.** Let the bot finish one move, then switch to Hot-seat. The idle Worker remains until another operation stops it or the app closes. **Fix.** Terminate the Worker when switching to Hot-seat, including after a completed reply. [Worker reply](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/castlesiege/main.ts:528) · [Mode change](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/castlesiege/main.ts:805)

**Unverified.** I did not rerun builds or browser suites in this read-only review. Real Safari audio, the S22+ trial, the known 10–11 px phone frame overflow, the side-by-side visual comparison, and live `dist/` hash parity remain outside this check. The T7 timing result also leaves open whether 4× CPU throttling reached the Worker. The verdict covers committed HEAD. The working tree already has separate focus-ring edits, which I did not validate. [T7 timing report](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/019-apps/build-T7.md:49) · [T8 and T9](C:/Users/rodri/Documents/Projects/rargu-os/docs/specs/019-apps/tasks.md:41)

## Round 2, verbatim

Round 2 verdict: hold the preview. Three Paint cases can still lose edits. I reviewed `git diff ea0a26b..HEAD -- site tests` at `0f5092e` and traced the affected code at that commit.

## High

1. **Paint misses edits to a floating selection.** **Observed.** Moving an already-lifted selection or clearing it changes pixels without advancing `version` or setting `dirty`. **Derived case.** Lift a selection, start Save, and move the selection again while PNG encoding waits. The PNG has the old position. Paint clears the unsaved mark, so Close, New, or Open can discard the move. **Smallest fix.** Call `touch()` when moving or clearing an already-lifted selection. Keep the existing undo behavior. [Selection move](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:752) · [Clear Selection](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:483) · [Save](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:942)

2. **An older Paint Save can overwrite a newer Save.** **Observed.** Paint writes each PNG before it checks the version. A `node -` model confirmed that an older Save can finish last and leave `dirty` false. **Derived case.** Hold Save A, draw another stroke, and let Save B finish to the same filename. Release A. With automatic downloads blocked, the Download link now offers the older PNG, and Close skips the prompt. **Smallest fix.** Prevent overlapping saves to the same path from committing out of order. [Paint write](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:942) · [Download record](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/files.ts:80)

3. **Paint Open starts its version check after the file import.** **Observed.** The host reads the selected file asynchronously before Paint records `version`. Open also has no request ID. **Derived case.** Hold the file read after the picker closes, draw a stroke, then release the read. Open accepts the stroke’s version and replaces the picture. If A and B are both decoding and A finishes first, A can also cause the newer B to be dropped. **Smallest fix.** Record the approved picture version and an Open request ID before launching the picker. Check both before replacing the picture. [Open command](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:973) · [Import read](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/memfs.ts:141) · [Open commit](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:925)

## Medium

4. **Close still takes its Download link from the last write.** **Observed.** The host captures `lastSave` before the timer. It still reads a shared record, and Paint and Music infer the Save choice from `dirty`. A `node -` model confirmed that a WAV write between the song write and Close acceptance can replace the record. **Derived case.** Hold a Paint Save, open Close, and release the Save while the question is open. Choose **Don’t save**. Close sees a clean picture and leaves a Download link anyway. **Smallest fix.** Pass the exact file from the Save chosen in the Close question to `win.close`. Pass no file for **Don’t save**. [Host snapshot](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/page.ts:114) · [Paint Close](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:1128) · [Music Close](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/main.ts:1034)

5. **A starting app can take focus before the first drag move.** **Observed.** The sheet takes hold of a title bar on pointer down. Pending app focus clears on pointer move. **Derived case.** Hold the Notes script, press another window’s title bar, and release the script before moving the pointer. Notes can take focus while the visitor holds the bar. **Smallest fix.** Cancel pending app focus when the sheet takes hold of the title bar. [Drag start](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:121) · [Focus cancellation](C:/Users/rodri/Documents/Projects/rargu-os/site/src/apps.ts:18) · [Ready handler](C:/Users/rodri/Documents/Projects/rargu-os/site/src/apps.ts:160)

6. **The wheel guard misses sheet gestures that disable iframes.** **Observed.** A minimap drag sets the shared `panning` state without adding to `fingers`. The wheel handler uses `fingers` to decide whether to cancel an event over an app. Safari’s `gesturestart` also returns before canceling over an app. **Derived case.** Hold a minimap drag, move the pointer over running Paint, and use Ctrl+wheel. If the event reaches the sheet over Paint, the handler leaves browser zoom available. **Smallest fix.** Use the shared gesture state to cancel wheel and Safari gesture events over an app while the sheet owns input. [Minimap drag](C:/Users/rodri/Documents/Projects/rargu-os/site/src/minimap.ts:119) · [Wheel and Safari handlers](C:/Users/rodri/Documents/Projects/rargu-os/site/src/gestures.ts:224)

**Other fixes checked in source.** A normal new stroke keeps Paint dirty and stops Save from authorizing Close, New, or Open. Once decoding starts, a new stroke also blocks the Open commit. Music’s first committed edit blocks the late demo and enables Play. Instruments marks the covered controls inert. The menu exposes the active item, disabled items, and submenu presence. The focus-ring change exempts text fields and clears `quiet` when focus leaves the frame. The full-width Start target and idle Worker fixes match their findings. [Paint](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/paint/main.ts:925) · [Music](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/main.ts:191) · [Instruments](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/music/parts.ts:437) · [Menus](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/ui/menu.ts:84) · [Focus ring](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/host/page.css:90) · [Start](C:/Users/rodri/Documents/Projects/rargu-os/site/src/site.css:502) · [Worker](C:/Users/rodri/Documents/Projects/rargu-os/site/apps/castlesiege/main.ts:807)

The retry deferral has one factual correction. A browser can cache a 404 heuristically without explicit cache headers. [Round-one disposition](C:/Users/rodri/Documents/Projects/rargu-os/docs/review/spec-019-impl-review-codex.md:22) · [HTTP Semantics §15.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.5)

**Unverified.** I did not run builds or browser suites. The two timing checks were in-memory models. Native picker and download timing, browser zoom, and visible focus behavior remain unverified.