# 019: The apps on their own pages (rebuild, part 3 of 4)

**Status:** Implementing · critiqued 2026-12-14 (Codex, 18 findings: 15 accepted, 3 partly) ·
**Owner approval:** 2026-12-14 ·
**Gates needed:** none for the build. G-push stays with the owner. 019 has no deploy.
**Related:** [spec 017](../017-new-sheet/spec.md) (R13 live areas, R14 Expand); [spec 018](../018-live-demos/spec.md)
(Done, merged `08bdf81`); [feature inventory](../../rebuild/feature-inventory.md) rows D4, N5, P3, P4, A1 to A8, W13;
[research](../../rebuild/research.md) Q6; [site/README.md](../../../site/README.md); specs 002 (app host),
003 (CastleSiege), 004 (Paint, Music, Notes); [OWNER_QUESTIONS](../../OWNER_QUESTIONS.md); critique
[`docs/review/spec-019-critique-codex.md`](../../review/spec-019-critique-codex.md).

## Why

On the new sheet, CastleSiege, Paint, Music and Notes are still pictures. On rargu.dev they run. The new site must
not go public with less (spec 020). 019 makes them run, each on its own page in an `<iframe>`. The browser then does
much of what today's app host does by hand: separate styles, separate keys, focus and modal dialogs. Today's host is
2,498 lines (**observed**, inventory D4).

## Claim labels

**observed** = I ran a command or read the file. **derived** = follows from observed facts. **inferred** = a guess,
with reasons. **Unverified** = not checked.

## Owner decisions this spec follows

| Decision | What 019 does |
|---|---|
| D4 b (2026-12-13) | Each app has its own page (`/apps/<name>/`), shown in its window by an iframe that loads on first use. |
| App start (2026-12-14) | "On a press": the window shows its picture with a Start button. One press starts the app. Nothing starts by itself, also not CastleSiege. This settles the conflict between D4 and inventory row P11 for the apps. |
| A3 music (2026-12-14) | Keep the CastleSiege theme and victory tune: off by default, in Options > Music. |
| W13 close (2026-12-14) | No close button in the bar. An app closes through its own menu. The option also said that an app out of view pauses its sound and animation and keeps its work (R6, named again for the approval). |
| Escape (2026-10-23) | In Notes, Esc alone leaves the text. In the other apps, Esc and then Tab leaves the app. |
| CastleSiege rules, WAV limit (2026-10-24) | No How to play or Rules items. WAV export is at most 90 s. |
| CastleSiege Close (2026-12-14) | Add Game > Close. It asks first when moves have been played. Today CastleSiege has no Close. |
| D3 b (2026-12-13) | Phones use "Tap to use" and Done for the apps. |

## Assumptions

1. The apps are in `src/apps/{castlesiege,paint,tracker,writer}`, with shared code in `src/apps/lib` and `src/ui`.
   They reach the host only through one `OS` object (`src/sdk/os.d.ts`). **observed**
2. They use a part of it: `fs` (readText, readFile, writeFile, readdir, stat, mkdir, resolve), `ui` (createWindow,
   alert, confirm, choose, prompt, notify, openFile, saveFile), `proc` (onSignal, and one `spawn` in Writer for a
   read-only document), `bus` (the `sys:theme` topic), `sys` (theme.get, openExternal), `env`, `argv`, `app`, `pid`,
   `log`, and the window object (title, menu, size, focus, close and its callbacks). **observed** for the direct calls
   (`grep`, Codex 18). T1 writes the full list, with the DOM helpers the apps use outside `OS`.
3. Window ids and app ids differ for two apps: window `music` runs `tracker`, window `notes` runs `writer`
   (`src/sheet/main.ts`). **observed**
4. Today an app starts by itself when its window is near the view, and a Quick tools icon also gives it the focus.
   **observed** (`src/sheet/main.ts`)
5. Paint, Music and Notes have File > Close, which asks about unsaved work. CastleSiege has no Close. **observed**
6. The bot's search is pure code, cut into 12 ms slices on the page's main thread (`castlesiege/bot.ts`). A
   same-origin iframe shares the sheet's main thread (research Q6). So the bot can delay the sheet, more so on a slow
   phone. **derived**
7. Today's sheet always gives the apps their desktop layout, also on phones. A phone layout exists in the code, but only
   test builds use it, and Paint and Music choose it once, at startup. **observed** (Codex 11) So 019 does not use it.
8. `site/src/live.ts` finds the live areas and their iframes once, at startup, and `site/src/expand.ts` adds its key
   listener only to iframes that exist when Expand is pressed. 019 creates iframes later, so both must change.
   **observed**
9. Events in an iframe do not reach the sheet: a press does not bring the window to the front, and Ctrl + wheel zooms
   the browser page, not the sheet. **derived**; T2 checks both in the three browsers.
10. One memory file system serves all apps today, so an app's settings (Notes word wrap, Paint grid) survive Close until
    a reload. **observed** (Codex 16)
11. The live site sends no header that blocks a same-origin iframe (`public/_headers`). **observed**
12. Spec 017 forbids imports from `src/` in `site/` and Vite plugins. Spec 020 deletes `src/`. So 019 copies the app
    code. **derived**

## Terms

- **App windows:** CastleSiege, Paint, Music, Notes.
- **App page:** `/apps/castlesiege/`, `/apps/paint/`, `/apps/music/`, `/apps/notes/`.
- **Ready:** the app's first view is drawn and it takes input. For Music, the demo song has also loaded, or its error
  shows and New and Open work.
- **Seen:** as in 018: the window overlaps the view, the tab is visible, and no other window is expanded.
- **Dirty:** the app has work that Close would lose. CastleSiege: at least one move in the current game.

## Requirements

`[Prop]` = proposed by this spec.

| ID | Requirement | Label | Level | Gate |
|---|---|---|---|---|
| R1 | **Four app pages.** Each app is a static page with its own HTML, JS and CSS, built by `site:build` with no Vite plugin and no import from `src/`. It also works when opened directly, filling the page. The sheet does not link to it. | [Prop] | unit + e2e | — |
| R2 | **Same apps.** Each app keeps today's features, texts, menus, shortcuts and look in its window (specs 003 and 004 with their later owner decisions: no CastleSiege rules items, WAV export at most 90 s), with only the changes in this spec. CastleSiege music stays off until the visitor turns it on. Paint's two-finger pan moves the picture with the fingers at any sheet zoom (004 R5). | [Prop] | e2e + preview | — |
| R3 | **Start on a press.** An app window shows its still and a Start button. Until a press, no file of that app is requested. Start, Enter or Space on it, or the app's Quick tools icon starts the app once. The still stays with a loading text until the app is ready, with no change in the window's size. Then the focus goes into the app, only if the visitor has not moved it, used other navigation or pressed Reset page. A Quick tools icon also gives the focus to an app that already runs (Music: the note grid; Notes: the text). A press on CastleSiege in the project list only moves the camera, as for every project. Without JavaScript there is no Start button. | [Prop] | e2e | — |
| R4 | **Failed start.** If the page, its script or its stylesheet does not load, `main()` throws, or the app is not ready in 15 s, the still stays with a short error and Try again. Try again makes a new iframe and starts once. The sheet and the other apps keep working. | [Prop] | e2e | — |
| R5 | **Window and app talk by messages.** The sheet and the app page send each other a short, typed list of messages (Approach 3). Each side accepts a message only from its own partner window and its own origin. The app can set the text of the title bar (Notes, Paint and Music show the file name and the unsaved mark, as today). | [Prop] | unit + e2e | — |
| R6 | **Pause when not seen.** When an app window stops being seen, its sound pauses and its animation stops; the app keeps its work. When it is seen again, sound goes on from the same place, if the visitor had it playing. While the app is not seen, nothing can start sound, also not a song that was still loading. A paused app is never removed by itself. Today music keeps playing when you pan away; this is a change. | [Prop] | e2e | — |
| R7 | **Close.** Close in the app's menu ends the app, removes its iframe, and the window shows its still and Start again with the focus on Start. If the app is dirty, it asks first, as today (Save, Don't save, Cancel; CastleSiege: Close, Cancel). If Save was chosen, the window keeps a Download link for that file under Start until the next start, because the browser does not report a blocked download. CastleSiege gets Game > Close. Start after Close gives a fresh app, also its settings; today the settings stay until a reload, so this is a small change. An app page that was opened directly reloads on Close. Reset page moves the windows home and does not close apps. | [Prop] | e2e | — |
| R8 | **Pointer.** A press in a running app brings its window to the front. Presses, drags and the wheel in the app act on the app; they never pan the sheet or drag the window. Ctrl or Command + wheel and a touchpad pinch over the app zoom the sheet at the pointer, as today, not the browser page. One gesture at a time, in both directions: during a pan, pinch or window drag, the iframe takes no pointer events (017 touch rule 5); while a pointer is down in an app, a second contact on the sheet or in another app does nothing. | [Prop] | e2e | — |
| R9 | **Phone.** Before a start, a tap on the window's picture starts the app and makes the window active, in one tap. After Done, the running app has the "Tap to use" cover, and a tap makes it active again without a new start. The 017 touch rules apply to an iframe that is added after the page has started. One window is active at a time. | [Prop] | e2e | — |
| R10 | **Expand.** A running app keeps its page and work through Expand and Restore. Start also works in an expanded window. An app always has its desktop layout. Where the view is narrower than the app's home width (a phone), the whole app is scaled down to fit the width, so nothing is cut off and nothing scrolls sideways. A directly opened app page does the same. | [Prop] | e2e + preview | — |
| R11 | **Keyboard.** The app page handles its own keys; the sheet does not listen inside it. Keys in an app never act on the sheet. Esc first closes the app's own menu, dialog or find bar, one level at a time. An Esc that the app does not use: in an expanded window it restores; on a touch screen it does what Done does; otherwise in Notes it moves the focus to the Notes window at once, and in the other apps Esc and then Tab does that (owner, 2026-10-23). Tab and Shift + Tab can also enter and leave each app in order; in the Notes text, Tab types spaces. In an expanded window, Tab from the last control of the app may go to the browser's own controls, as with a native dialog, but never to the sheet behind. | [Prop] | e2e | — |
| R12 | **Dialogs and files.** App dialogs stay inside the app's page and follow 002 R3 and R4 (modal, focus returns, Esc cancels). A menu opened from a dialog shows above it and works by pointer and keyboard (CastleSiege's bot level in New Game). Open… uses the browser's file picker, opened by the visitor's press in the app. Save downloads the file, and a Download link shows too (002 R6, 004 R13). Files live in memory only, one set per app page, and are gone after Close or a reload. | [Prop] | unit + e2e | — |
| R13 | **The bot does not block the sheet.** CastleSiege's bot searches in a Web Worker. For the same full game state, rules, level, style and seed it picks the same move as today. New game, Undo, a change to Hot-seat, a successful Open and Close stop a running search and a move that waits to be shown. A canceled Open does not. | [Prop] | unit + e2e | — |
| R14 | **Theme and motion.** The apps follow the system's light or dark setting and `prefers-reduced-motion`, at start and on a change, as today (002 R14, R16; 003 R9). | [Prop] | e2e | — |
| R15 | **Requests and size.** The sheet's own limit stays: at most 27 KiB gzip of JS and CSS before the first input. An app page requests only its own page, scripts, styles, fonts, songs and icons, all same-origin. Songs and the music player load only when music first plays (CastleSiege). "Play online" opens a new tab and makes no other request. No browser storage. | [Prop] | unit + e2e | — |
| R16 | **The live site does not change.** `npm run build` writes the same `dist/` files as on `main`. `npm test` and `npm run e2e` pass. | [Prop] | unit + e2e | — |
| R17 | **Docs.** `site/README.md` describes the app pages, the messages and how to add an app, and corrects its live area rules. The index has the 019 row. Each task has its build report. | [Prop] | review | — |

### Acceptance

The e2e tests run on a fresh `site:build`, in Chromium, Firefox and WebKit for every task. The old e2e tests of specs
002 to 004 are the reference for behavior; each ported case names its old test.

- **R1.a** Given the build, when each app page opens directly at 1280 × 800 and at 390 × 844, then the app is ready,
  every control is inside the page or inside a list that scrolls, and the page has no sideways scroll.
- **R1.b** Given `site/`, when lint runs, then no file imports from `src/`, and the Vite config has no plugin.
- **R2.a** Given each app at its home size in light and dark, when it is ready, then a screenshot of the whole window
  matches today's site in the same state, and each difference is listed with its reason for the owner.
- **R2.b** Given a table in the build report of every menu item, shortcut and control of each app with its expected result
  (from the old test, or from today's site where no old test exists), when each is used, then it gives that result.
  Given a two-finger move of 40 px in Paint at sheet zooms 0.6 and 1, then the picture moves 40 px on the screen (± 2).
- **R2.c** Given the copied CastleSiege `engine/` and `ai/` folders, which 019 does not change, when the unit tests run,
  then each file is equal to its `src/` original.
- **R3.a** Given the desktop and the phone start view, when the page has loaded and the camera has panned over all four
  app windows, then there is no iframe and no request for an app's page, script, style, song or icon.
- **R3.b** Given each app and a held-back app script, when Start is pressed twice, then one iframe exists, the loading
  text shows, and the window's box does not change. When the script is released, `main()` has run once and the focus is
  in the app. If the visitor focused another window in between, the focus stays there.
- **R3.c** Given a press on each Quick tools icon, then the camera shows the window and the app starts; a second press,
  after the focus went elsewhere, puts it back in the running app. Given Reset page during a start, then the app does not
  take the focus. Given a press on CastleSiege in the project list, then the camera moves and no app starts.
- **R4.a** Given, separately, a failed page, script and stylesheet, a `main()` that throws, and a script that never
  answers, when the app is started, then the error and Try again show; after the fault is removed, Try again gives a
  ready app and exactly one iframe. Given Music's demo song held back or broken, then Music is not ready until the song
  loads, or it shows its error and New and Open work.
- **R5.a** Given a message with, separately, a wrong origin, a wrong sender and an unknown type, when the sheet or the app
  receives it, then nothing changes.
- **R5.b** Given an edit in Notes, then the title bar shows the unsaved mark; after Close, the bar shows its first text.
- **R6.a** Given Music playing and, separately, CastleSiege's theme playing, when the window is panned out of the view,
  the tab is hidden, or another window is expanded, then the audio clock stops within 250 ms; when it is seen again, the
  clock goes on from the same song position. A song the visitor stopped stays stopped. Given a song that is still loading
  when the window goes out of view, then no sound starts until the window is seen. Given a CastleSiege move or win while
  it is not seen, then no CSS animation runs and the board is right when it is seen again.
- **R7.a** Given each app when clean and when dirty, when Close is used, then a clean app closes at once and a dirty app
  asks; Cancel keeps the same work, and so does a canceled file name; accept removes the iframe, shows the still and puts
  the focus on Start. Given automatic downloads blocked, when Save is chosen at Close, then the window's Download link
  gives the same bytes.
- **R8.a** Given a running app behind another window, when the visitor presses in it, then its window is on top. Given a
  40 px drag in Paint, then a line is drawn and neither the camera nor the window moves. Given Ctrl + wheel over it at
  sheet zooms 0.6 and 1, then the sheet zooms at the pointer (± 1 px), and the app's wheel event was canceled, so the
  browser zoom does not change. The WebKit gesture events are tested the same way.
- **R8.b** Given a touch stroke in Paint that is still down, when a second finger moves 100 px on the paper, then the
  camera does not move and the stroke goes on. After the first finger is up, the next contact on the paper pans. A
  canceled stroke leaves nothing blocked.
- **R9.a** Given a 390 × 844 touch page, when the visitor taps CastleSiege's picture once, then the app starts and the
  window is active; Done covers it; a 100 px move on the cover pans and the app gets no pointer event; a second tap
  makes it active with the same game.
- **R10.a** Given a game with two moves at 390 × 844, when the window is expanded, the phone is turned, and the window is
  restored, then the moves are the same, the iframe loaded once, and while expanded every control was inside the view's
  width. Given a Start pressed in an expanded window, then the app starts in it and Esc restores it.
- **R11.a** Given each app running on the desktop, when Tab and Shift + Tab go through the page, then they enter the app,
  leave it and reach the window before and after it (Notes: Esc, then Tab or Shift + Tab; the others also Esc, then Tab).
  An arrow key or Home in an app does not move the camera or the window. Given a submenu in a dialog in an expanded
  window, then the first Esc closes the submenu, the second the dialog, and the third restores the window.
- **R12.a** Given the open, save, large-file and invalid-file cases of `host-files.spec.ts` and the three Quick tools
  specs, then each passes on the app pages, with a dirty Open and a canceled picker. Given CastleSiege's New Game dialog,
  then a bot level can be chosen by pointer and by keyboard.
- **R13.a** Given 20 fixed full game states (some with repeated positions) at each level with fixed seeds, then the built
  Worker's move equals the move of today's `think()`. Given a running search and, separately, a waiting move, when the
  visitor uses New, Undo, Hot-seat, a successful Open or Close, then no late bot move appears; after a canceled Open it
  does.
- **R14.a** Given a running app, when the color scheme or the motion setting changes, then its colors, icons and motion
  change with no reload, and its work stays.
- **R15.a** Given the e2e run, then every request is same-origin and in R15's list, the sheet's pre-input JS and CSS are
  at most 27 KiB gzip, and `localStorage`, `sessionStorage` and IndexedDB are empty after each app was used.
- **R16.a** Given `main` and the 019 branch in clean worktrees, then the `dist/` file lists and SHA-256 hashes are equal.

## Approach

1. **Copy the apps.** Copy the four apps, `src/apps/lib` and the used parts of `src/ui` to `site/apps/`, without the
   resume app. Keep the app code as it is, except where this spec names a change. Copy the songs, the theme files and
   the icons they use. The old copies stay for the live site until 020 deletes them.
2. **One small page host.** `site/apps/host/` gives one app its `OS` object on its own page. The page has one app, so
   these parts of today's host are not copied: the registry, scoped CSS (`scripts/host-css.ts`), the member trap,
   background starts, pointer claims, process lists and the bus between apps. Dialogs and child windows use the native
   `<dialog>` with `showModal()`, which brings the focus trap, the Esc close and the top layer. The menu row, the
   shortcut matcher, the memory files and the download rule are copied and cut down. Writer's `spawn` for a read-only
   document cannot happen on the sheet (**inferred**, T1 proves it or keeps the behavior). Menus open inside the top
   open dialog, or they would be under it. The phone layout code of the apps stays unused.
3. **Messages** (`postMessage`, origin and source checked, one typed file used by both sides):
   - app → sheet: `ready`, `failed`, `title`, `closed` (with the saved file, if any), `press` and `release` (a pointer
     went down, the last one went up or was canceled), `leave` (Esc not used), `zoom` (factor and pointer place; the app
     page cancels the browser's own zoom itself, because a message comes too late for that).
   - sheet → app: `seen` (true or false), `focus`.
4. **The sheet side.** One small module, `site/src/apps.ts`, owns Start, the iframe, the loading and error states and
   Close. It creates the iframe on the press and removes it on Close; it never changes `src` (that adds a Back step) and
   never moves the iframe in the page (that reloads it). `demos/index.ts` already computes near and seen from data;
   019 takes "seen" out of it into a shared function, so there is one rule.
5. **Live areas.** `live.ts` works from the current iframe, not from a list made at startup. `live.ts` and `expand.ts`
   stop adding key listeners inside iframes; they act on the `leave` message. The scale for a narrow view is one CSS
   transform on the iframe. On a touch screen the cover is the start control: its text is "Tap to start" before the
   start and "Tap to use" after it.
6. **Bot in a Worker.** `new Worker(new URL("./bot-worker.ts", import.meta.url), { type: "module" })`, which Vite
   bundles with no plugin. `think()` stays as it is. Stopping a search ends the Worker.
7. **Pause.** Each app page has one `AudioContext` (the Tracker engine's). `seen: false` suspends it and stops the
   app's `requestAnimationFrame` loop and CSS animations; `seen: true` resumes the context only if a song should play.
   The engine's `audioContext()` resumes the context on each call today, so it must also check `seen`.

Rejected: the app host in the page (D4); a framework or a message library (a short list needs none); `sandbox` on the
iframe (it is our own code, and it blocks downloads and dialogs unless each is allowed again); `loading="lazy"`
(it starts apps with no press); one shared host page with `?app=` (four apps in one build entry); removing paused apps
to save memory (it loses the visitor's work); the apps' phone layout (it was never public, it must learn to switch while
the app runs, and it changes hot-seat play; scaling is simpler).

### Prior art

| Choice | Platform docs | Other prior art | This spec |
|---|---|---|---|
| App in an iframe, with messages | MDN `Window.postMessage` ("always verify the sender's identity using the origin and possibly source") | Research Q6 sources | R5, Approach 3 |
| Modal dialogs | MDN `<dialog>`, `HTMLDialogElement.showModal()` | Today's panels (`src/sheet/host/window.ts`) | R12, Approach 2 |
| Search off the main thread | MDN "Using Web Workers"; Vite "Web Workers" (`new URL`, `import.meta.url`) | Today's 12 ms slices (`bot.ts`) | R13 |
| Pause audio | MDN `AudioContext.suspend()` and `resume()` | 018 R4 pause rule | R6 |
| Many pages in one build | Vite "Multi-Page App" (HTML inputs) | 018 demo entries | R1 |

The quoted documentation is from memory and is **Unverified** until T1 checks the pages.

## Boundaries

- **Always:** copy, never import from `src/`. Run `npm run lint`, `npm test`, `npm run site:e2e:all` and
  `npm run e2e` before a task is done (lesson of 018: Firefox and WebKit in every task).
- **Ask first:** a visible change to an app beyond this spec. A new package. A request to another host (G-net). Any
  change under `src/`. Raising a budget. A change to what an existing check measures.
- **Never:** deploy in 019. Use browser storage. Put the email address in a served file. Read or print
  `content/private/`. Commit `art-source/`, `.claude/` or `tools/`.

## Out of scope

- The switch-over, the deletion of `src/`, the phone checks on a real S22+, the resume page (spec 020).
- New app features, saved files between visits, sharing files between apps, sound effects.
- Real online play inside the sheet. "Play online" stays a link to castlesiege.fly.dev.

## Open questions

None for the owner now. Visible changes in this spec, for the approval: nothing starts by itself (R3); sound pauses when
you pan away, change tabs or expand another window (R6); CastleSiege has Close, and an app's settings start fresh after a
Close (R7); an expanded app on a phone is scaled to fit the width (R10).

## Go/no-go

`Go/no-go:` on a fresh `site:build`, headless Chromium:

1. **Size:** the sheet's pre-input JS and CSS stay at most 27 KiB gzip. The JS and CSS that an app page loads until it is
   ready total at most 45 KiB gzip for each app, measured from the responses with an empty cache (`gzip -9` of each
   file). The bot Worker loads at the first bot turn and is at most 15 KiB. For scale (**observed**, `gzip -9` of the
   files in the local `dist/` of 2026-12-14, host and shared files included): about 42 kB for CastleSiege today.
2. **Start:** phone profile, Fast 4G, CPU 4× slower: from the press on Start to ready, at most 1.5 s for each app
   (median of 5 runs). Proposed number, no measurement yet (**Unverified**).
3. **Sheet stays smooth:** phone profile, CPU 4× slower: during a 2 s pan with CastleSiege in view, no main-thread task of
   the sheet or the app page is over 50 ms, and the sheet reads no layout in script. The test checks that a search at
   level Hard ran, and that its move was drawn, during the pan.

The S22+ frame gate and the owner's phone trial run in spec 020, with the apps in place.

## Verification plan

| Level | Command or check | Covers |
|---|---|---|
| unit | `npm run lint`, `npm test`, `npm run site:build` | R1, R2.c, R5, R12, R13, R15 |
| e2e | `npm run site:e2e:all` (Chromium, Firefox, WebKit) | R1 to R15, Go/no-go 1 to 3 |
| live site | `npm run build` on `main` and the branch, file-by-file SHA-256; `npm run e2e` | R16 |
| preview | `compare-vs-mock` against a local build of today's site, each app window; the owner tries the preview on the desktop | R2, R10 (feel) |
| review | `ponytail-review` and a Codex implementation review | all |

## Approval record

2026-12-14 — the owner: "Approve spec 019". Scope: the whole spec, R1 to R17, as critiqued, with its four visible
changes: no app starts by itself; sound pauses when the app is not seen; CastleSiege has Close and settings start fresh
after a Close; an expanded app on a phone keeps the desktop layout, scaled to the width. Push and deploy are not included.
