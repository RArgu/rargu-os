# Spec 019: Codex critique

- Critic: Codex CLI 0.177.4, model gpt-6.2-sol, effort high, read-only sandbox, 2026-12-14. Input: the first draft of
  `docs/specs/019-apps/spec.md` (not committed).

## Output (verbatim)

**Verdict — Revise before approval.** Code and test review only. Browser behavior is **Unverified**.

1. **High — Save during Close can lose work.** **Observed:** Paint, Music, and Notes offer Save, Don’t save, and Cancel. The browser gives the host no download result, so it always offers a link. [`src/apps/lib/open.ts:85`](src/apps/lib/open.ts#L85), [`src/apps/paint/main.ts:1305`](src/apps/paint/main.ts#L1305), [`src/apps/tracker/main.ts:1270`](src/apps/tracker/main.ts#L1270), [`src/apps/writer/main.ts:438`](src/apps/writer/main.ts#L438), [`src/sheet/host/fs.ts:33`](src/sheet/host/fs.ts#L33). **Derived:** Removing the frame can remove the visitor’s only way to get the file. Require the download offer to survive Close. Test its bytes with automatic downloads blocked, plus canceled filename and failed save.

2. **High — R8 guards only gestures that start on the sheet.** **Observed:** Today a stroke in Paint prevents a second contact on the paper or another app from acting. Reset or blur cancels the stroke and releases capture. [`src/sheet/main.ts:298`](src/sheet/main.ts#L298), [`tests/e2e/compact-host.spec.ts:91`](tests/e2e/compact-host.spec.ts#L91), [`tests/e2e/host-input.spec.ts:515`](tests/e2e/host-input.spec.ts#L515). **Derived:** Disabling iframe hit testing cannot end a stroke the child already captured. Require one gesture owner in both directions. Test a second contact and cancellation during a stroke.

3. **High — The expanded Tab handler can override an app dialog.** **Observed:** Expand handles Escape and Tab on documents that exist when it opens. Its Tab list includes the sheet bar and controls inside the frame. [`site/src/expand.ts:9`](site/src/expand.ts#L9), [`site/src/expand.ts:135`](site/src/expand.ts#L135). **Derived:** A native dialog needs first use of Escape and Tab. A parent listener can prevent native cancellation or move focus to Restore. Give the child dialog priority. Test Tab both ways and three Escapes with a submenu inside a dialog inside Expand.

4. **High — The native dialog can break CastleSiege’s level menu.** **Observed:** New Game opens the level picker through `popupMenu`, which appends to `overlayRoot()`. That helper can return the page body. [`src/apps/castlesiege/main.ts:841`](src/apps/castlesiege/main.ts#L841), [`src/ui/menu.ts:47`](src/ui/menu.ts#L47), [`src/ui/menu.ts:200`](src/ui/menu.ts#L200), [`src/ui/dom.ts:79`](src/ui/dom.ts#L79). **Derived:** A popup outside a modal dialog cannot escape the dialog’s top layer with `z-index`. Put its popup inside the dialog. Test choosing a level by pointer and keyboard.

5. **High — The audio pause design can resume sound while the app is hidden.** **Observed:** CastleSiege loads its player and song asynchronously. The engine resumes a suspended context whenever `audioContext()` is called. Tracker also has a scheduler timer, and CastleSiege has CSS animations. [`src/apps/castlesiege/music.ts:9`](src/apps/castlesiege/music.ts#L9), [`src/apps/tracker/engine.ts:835`](src/apps/tracker/engine.ts#L835), [`src/apps/tracker/engine.ts:440`](src/apps/tracker/engine.ts#L440), [`src/apps/castlesiege/styles.css:395`](src/apps/castlesiege/styles.css#L395). **Derived:** Suspending once and canceling one frame loop misses pending playback and CSS motion. Keep visibility separate from play intent. Test hiding during song load, a denied resume followed by an in-app retry, and a move or victory while hidden.

6. **Med — R11 changes the owner’s Escape decision.** **Observed:** The owner chose Escape alone for Notes and Escape then Tab for the other apps. Writer’s next Tab skips the Notes window. [`docs/OWNER_QUESTIONS.md:59`](docs/OWNER_QUESTIONS.md#L59), [`src/apps/writer/main.ts:387`](src/apps/writer/main.ts#L387). Keep both desktop routes. Use a child-to-sheet focus handoff for Notes. Test the next Tab and Shift+Tab from the actual destination.

7. **Med — R8 treats modifier-wheel and trackpad pinch as one input.** **Observed:** The new sheet supports Ctrl or Command plus wheel and separate Safari gesture events. [`site/src/gestures.ts:223`](site/src/gestures.ts#L223), [`site/src/gestures.ts:239`](site/src/gestures.ts#L239). **Derived:** The child must cancel browser zoom during the event and map its local pointer through the frame’s scale. A message alone cannot cancel it. Test at non-unit scale and check browser zoom separately from `visualViewport.scale`.

8. **Med — Music can announce Ready before the demo is playable.** **Observed:** Tracker returns from `main()` without awaiting `openDemo()`. The old tests also let New or Open recover from a failed demo. [`src/apps/tracker/main.ts:1293`](src/apps/tracker/main.ts#L1293), [`tests/e2e/quick-tools-music.spec.ts:101`](tests/e2e/quick-tools-music.spec.ts#L101), [`tests/e2e/quick-tools-music.spec.ts:218`](tests/e2e/quick-tools-music.spec.ts#L218). Define Ready by the parsed demo or an explicit usable error state. Test held and corrupt demo files.

9. **Med — Open depends on the frame’s own user activation.** **Observed:** Paint opens the picker after a discard check and an awaited directory lookup. The host calls `input.click()`. [`src/apps/paint/main.ts:1132`](src/apps/paint/main.ts#L1132), [`src/sheet/host/fs.ts:105`](src/sheet/host/fs.ts#L105). **Derived:** Delayed work or a parent message can leave the frame without activation. Open the picker from the app’s own action. Leave a clickable Open button if another press is needed. Test dirty Open and picker cancel.

10. **Med — Quick tools must activate an already-running app.** **Observed:** Today the Music icon focuses the grid and the Notes icon places the caret. Reset or another navigation invalidates a pending start’s focus request. [`tests/e2e/quick-tools.spec.ts:477`](tests/e2e/quick-tools.spec.ts#L477), [`src/sheet/main.ts:255`](src/sheet/main.ts#L255). Require activation on every icon press. Let only the latest navigation claim focus. Test reuse and Reset during Start.

11. **Med — The compact layout exists, but live switching is new work.** **Observed:** Compact is a test-build option. Paint and Tracker call their layout functions at startup. CastleSiege compact mode also flips the hot-seat board by turn. [`src/sheet/host/os.ts:197`](src/sheet/host/os.ts#L197), [`src/apps/paint/main.ts:1326`](src/apps/paint/main.ts#L1326), [`src/apps/tracker/main.ts:1293`](src/apps/tracker/main.ts#L1293), [`src/apps/castlesiege/main.ts:205`](src/apps/castlesiege/main.ts#L205). Require reachable controls and retained work. Reuse desktop layout with scrolling where it fits the task. If compact stays, test all three apps across Expand, Restore, and rotation.

12. **Med — Paint’s two-finger pan needs its own requirement.** **Observed:** Spec 004 requires the picture to follow both fingers at any sheet zoom. Paint measures a transform that it can see from its own document. [`docs/specs/004-quick-tools/spec.md:40`](docs/specs/004-quick-tools/spec.md#L40), [`src/apps/paint/main.ts:927`](src/apps/paint/main.ts#L927), [`tests/e2e/compact-quick-tools-paint.spec.ts:165`](tests/e2e/compact-quick-tools-paint.spec.ts#L165). **Derived:** The old probes cannot see the outer frame transform. Use child-local deltas and test displacement at two sheet zooms. R9.a only pans an inactive cover.

13. **Med — R13 needs full game state and a reply lifetime.** **Observed:** `think()` reads a clock to yield. Node and depth budgets pick the move, and the game state includes repetition counts. A completed search can still have a pending reply timer. [`src/apps/castlesiege/bot.ts:88`](src/apps/castlesiege/bot.ts#L88), [`src/apps/castlesiege/engine/types.ts:71`](src/apps/castlesiege/engine/types.ts#L71), [`src/apps/castlesiege/main.ts:674`](src/apps/castlesiege/main.ts#L674). Compare the built Worker with today’s search on identical full states and rulesets. Cancel pending replies too. Test Hot-seat and successful Open, plus a canceled Open.

14. **Med — The pan test can miss the work it claims to measure.** **Observed:** The existing layout counter patches only the parent document. Applying a bot reply can render the child and read layout. [`tests/site-e2e/layout-reads.ts:4`](tests/site-e2e/layout-reads.ts#L4), [`src/apps/castlesiege/main.ts:229`](src/apps/castlesiege/main.ts#L229), [`src/apps/castlesiege/main.ts:693`](src/apps/castlesiege/main.ts#L693). Count sheet layout reads and measure main-thread tasks across both documents. Assert that a real Hard search and its reply overlap the measured pan.

15. **Med — R2 cites superseded behavior and misses Music’s title.** **Observed:** The owner removed CastleSiege’s Rules items and capped WAV export at 90 seconds. Music shows the filename and unsaved mark. [`docs/specs/003-castlesiege-live/spec.md:127`](docs/specs/003-castlesiege-live/spec.md#L127), [`docs/specs/004-quick-tools/spec.md:125`](docs/specs/004-quick-tools/spec.md#L125), [`src/apps/tracker/main.ts:1089`](src/apps/tracker/main.ts#L1089). Name those behaviors in R2 and R5. Mark offscreen pause as proposed. The W13 decision records menu-only Close. [`docs/OWNER_QUESTIONS.md:104`](docs/OWNER_QUESTIONS.md#L104).

16. **Med — Close now clears settings that survive today.** **Observed:** The host creates one memory filesystem for the sheet. Close clears the run, and apps keep preferences under `~/.config/`. [`src/sheet/host/load.ts:126`](src/sheet/host/load.ts#L126), [`src/sheet/host/load.ts:363`](src/sheet/host/load.ts#L363), [`src/apps/lib/open.ts:20`](src/apps/lib/open.ts#L20). Preserve each Quick tool’s preferences in sheet memory until reload, or name the change for approval. Define where standalone Close returns the visitor.

17. **Med — The size limits lack a reproducible baseline.** **Observed:** A read-only Node `gzipSync` level-9 sum of the existing `dist/assets` gives Notes **30,225 bytes** for its app, lazy host, and newly fetched shared files. **Unverified:** The artifact’s build commit and the draft’s 29.3 kB value. The old host starts separately, and 018 counts near demos before input. [`src/sheet/main.ts:236`](src/sheet/main.ts#L236), [`docs/specs/019-apps/spec.md:214`](docs/specs/019-apps/spec.md#L214), [`docs/specs/018-live-demos/spec.md:195`](docs/specs/018-live-demos/spec.md#L195). Pin the baseline commit, cache state, and exact byte counts. Count the Worker at first bot use. Audit actual asset requests, since R3.a only checks `/apps/`.

18. **Low — The OS audit and acceptance checks can miss regressions.** **Observed:** The draft omits `os.pid`, the returned window methods, and direct DOM dependencies. R2.b has no expected result when a control has no old test. R2.c allows exceptions with a reason alone. [`src/apps/lib/open.ts:63`](src/apps/lib/open.ts#L63), [`src/sheet/host/window.ts:361`](src/sheet/host/window.ts#L361), [`src/ui/dom.ts:63`](src/ui/dom.ts#L63), [`docs/specs/019-apps/spec.md:103`](docs/specs/019-apps/spec.md#L103). List actual adapter calls and expected results for changed paths. Drop file equality for adapted code. Test wrong origin and wrong sender independently.

## Dispositions (lead)

| # | Disposition | Change to the spec |
|---|---|---|
| 1 | Accepted | R7, R7.a: the window keeps a Download link after Save at Close. |
| 2 | Partly | R8, R8.b: one gesture in both directions. Reset cannot be pressed during a stroke, because the second contact does nothing, so the sheet needs no cancel message. |
| 3 | Accepted | R11, Approach 5: the app page handles its own keys. The sheet stops listening inside iframes. |
| 4 | Accepted | R12, R12.a, Approach 2: menus open inside the open dialog. |
| 5 | Accepted | R6, R6.a, Approach 7: `seen` is separate from what the visitor wants to play; loading songs and CSS animation included. |
| 6 | Accepted | R11, R11.a follow the owner's decision of 2026-10-23. |
| 7 | Accepted | R8, R8.a, Approach 3: Command, touchpad pinch, the app cancels the browser zoom. |
| 8 | Accepted | Terms (Ready), R4.a. |
| 9 | Accepted | R12, R12.a. |
| 10 | Accepted | R3, R3.c. |
| 11 | Accepted | R10: no phone layout. The app is scaled to fit the width. |
| 12 | Accepted | R2, R2.b: Paint's two-finger pan at two sheet zooms. |
| 13 | Accepted | R13, R13.a: full states, waiting moves, Hot-seat, canceled Open. |
| 14 | Accepted | Go/no-go 3: both documents; a search and its move must happen during the pan. |
| 15 | Accepted | R2, R5, the decision table, the OWNER_QUESTIONS row. |
| 16 | Partly | Settings start fresh after Close: simpler, and listed for the owner's approval in place of carrying them over. Direct pages reload on Close (R7). |
| 17 | Partly | One fixed limit for each app page, measured from responses, in place of a baseline per app. The Worker has its own limit. R3.a checks assets too. |
| 18 | Accepted | Assumption 2, R2.b (a table of expected results), R2.c (only the unchanged folders), R5.a. |
