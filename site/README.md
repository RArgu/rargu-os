# Live areas for specs 018 and 019

A live area is a container with `data-live` inside a `[data-win]` window. Mark the interactive part of `.demo-area` before the sheet starts.
Keep the bar, project links and still pictures outside the live area. Spec 017 ships only still pictures.

```html
<div class="demo-area" data-live>
  <iframe title="Drawing app" srcdoc="..."></iframe>
</div>
```

## How the sheet handles input

- On a touch-first screen (`pointer: coarse`), the sheet adds a **Tap to use** cover. The content is inert and the iframe has `pointer-events: none`.
- On the sheet, swipe on the cover to pan. Add a second finger to pinch. A tap moves less than 15 CSS px and lasts less than 300 ms.
- Tap the cover to activate the window. Unless the window is expanded, the sheet fits its width at up to 100% zoom. The app now receives touches, including pinches.
- Use **Done** in the bar to restore the cover. On the sheet, you can also tap the paper or press Esc. Activating another window restores the first cover.
- In an expanded window, press Esc or **Restore** to return to the sheet. **Expand** and **Restore** share one bar button with two inline SVG icons.
- On a mouse screen (`pointer: fine`), every live area takes input immediately. There is no cover or Done button.
- During a sheet pan, pinch or window drag, the sheet sets `pointer-events: none` on every iframe. When the gesture ends, each iframe returns to its previous state.

## Rules for the app

Keep the container in place. The sheet finds live areas only at startup. Use a same-origin iframe so the sheet can hear Esc inside it.
Handle input inside the app. Do not call `preventDefault()` on sheet events or override the sheet's pointer settings.
Do not use browser storage. A network request from the app needs the owner's OK in its spec (G-net, `AGENTS.md`).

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
