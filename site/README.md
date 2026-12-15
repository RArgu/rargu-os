# Apps (spec 019)

CastleSiege, Paint, Music and Notes are pages of their own at `/apps/<id>/`. The sheet shows each one in its window in a
same-origin iframe. The same page also works when you open its address directly.

## Where they live

- `site/app-entries.ts` lists the apps. The build and the sheet's markup (`data-app`) both use this list.
- `site/apps/<id>/`: `index.html`, `page.ts` (calls `start()`), `main.ts` (the app), `styles.css`.
- `site/apps/host/`: what each page needs around the app: theme, menu row, dialogs, files in memory, shortcuts, input.
- `site/apps/ui/` and `site/apps/lib/`: shared controls and helpers. `site/apps/music/engine.ts` also plays the CastleSiege songs.
- Sheet side: `site/src/apps.ts` (Start, loading, errors, Close), `live.ts` (cover, Done, Esc, zoom), `messages.ts`.

## Start, pause and Close

- **Start:** no file of an app is requested before a press on Start or on its Quick tools icon. The still stays until the app
  sends `ready`. After an error or 15 s, the window shows Try again.
- **Seen:** the page has `html[data-seen]` and sends the event `seenchange`. An app that is not seen makes no sound and runs
  no animation. It keeps its work and is never removed by itself.
- **Close:** the app calls `win.close(saved)`. The sheet removes the iframe and shows the still again. Only a Save in the
  Close question leaves a Download link under Start.

## Messages

`site/src/messages.ts` has the types. Each side accepts a message only from its partner window and its own origin.

| From  | Message             | Meaning                                                                      |
| ----- | ------------------- | ---------------------------------------------------------------------------- |
| App   | `ready`, `failed`   | The start ended                                                              |
| App   | `title`             | Text for the window's bar                                                    |
| App   | `closed` (`file`)   | The app ended; `file` is the saved copy                                      |
| App   | `press`, `release`  | A pointer is down in the app; the sheet takes no other gesture               |
| App   | `leave` (`tab`)     | Esc that the app did not use; `tab`: the next Tab leaves the window          |
| App   | `zoom`              | Ctrl or Command + wheel, or a touchpad pinch                                 |
| Sheet | `seen`              | The window came into view or left it                                         |
| Sheet | `focus` (`pointer`) | Focus the `[data-app-focus]` element; no focus ring after a start by pointer |

## Input

- On a mouse screen, a running app takes input at once. There is no cover and no Done button.
- On a touch-first screen (`pointer: coarse`), a tap on the still starts the app and makes its window active. **Done** puts a
  **Tap to use** cover on the app; its iframe is then `inert`. A tap on the cover makes it active again, with no new start.
- One window is active at a time. A swipe or a pinch on a cover moves the sheet.
- During a pan, a pinch or a window drag, iframes take no pointer events.
- Esc goes to the app first. If the app does not use it, the sheet gets `leave`.
- An app always has its desktop layout. In a narrower view the whole page is scaled to the width.

The same cover rules apply to any `[data-live]` container that is in the page when the sheet starts.

## Add an app

1. Add its id to `site/app-entries.ts`. The window with that id must exist in the content.
2. Make `site/apps/<id>/index.html` and `page.ts`, as for Notes. `start()` takes the manifest, the home size and `main`.
3. In `main(os)`, call `os.ui.createWindow()`, fill `win.root`, and mark the first control with `data-app-focus`.
4. Use `focus({ preventScroll: true })`. Stop timers and sound in `os.proc.onSignal`.
5. No browser storage, no request to another host (G-net, `AGENTS.md`), no import from `src/`.
6. Add it to `tests/site-e2e/app-steps.ts`. A page has a limit of 45 KiB of JS and CSS (gzip); `site/checks.ts` fails the
   build above it.

# Demos (spec 018)

Five project windows run a demo in their demo area: Castle Wars, Pentimento, InstaCAD, Crawler and Insider
Trading. Demos are not live areas: they have no cover and no Done button. On a touch screen, a tap on a demo button
presses it, and a press that moves more than 15 px pans the sheet. With a mouse, a press on a demo button that moves
does nothing.

## Where they live

- Each demo has `site/src/demos/<id>.ts` and `<id>.css`. The frame lives in `index.ts`.
- Markup: the `demos` table in `site/build-page.ts`. The still stays the first child of `.demo-area`; the demo's
  markup is in a `<template>` until the demo loads.
- Assets: `site/public/castlewars/` (sprite sheets) and `site/public/media/` (InstaCAD poster and video).
- Build: `site/demo-entries.ts` lists the demos. Vite builds each one as its own entry; `site/checks.ts` writes the
  hashed URLs into the templates' `data-js` and `data-css`.

## When a demo loads and runs

- **Load:** after the page's `load` event, the first time the window is near the view (the view grown by half its
  width left and right and half its height above and below), or when focus enters the window. Until the demo is ready,
  the still and a loading state show. A failed load shows Retry, which fetches the files again with fresh URLs.
- **Run:** only while the window overlaps the view, the tab is visible, and no other window is expanded. A demo that
  stops being seen pauses and keeps its state.
- The rule uses the window data and the camera. A demo reads no layout on a tick: it measures on mount, on a resize
  and on a theme change.

## Add a demo

1. Add its markup to the `demos` table in `site/build-page.ts`, and its id to `site/demo-entries.ts`.
2. Write `site/src/demos/<id>.ts` with `mount(area)` (resolve when the demo is ready), `show(seen)` and
   `unmount()`, and `<id>.css`.
3. Check reduced motion in each demo. Keep each built entry free of static imports so Retry can reload it.
   No browser storage, no request to another host (G-net, `AGENTS.md`).

## Castle Wars frames

The frame data `site/src/demos/castlewars-frames.ts` is generated from the Aseprite JSON files in
`site/art/castlewars/` and checked in. After an art change, run `node site/generate-castlewars.ts`. `site:build`
runs it with `--check` and fails when the checked-in file is out of date or an art file is missing or broken.
