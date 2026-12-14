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
