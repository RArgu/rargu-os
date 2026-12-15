# Spec 019: ponytail review

Lead: Claude, 2026-12-15. Range `08bdf81..ea0a26b`. Assumed load: one visitor per page, static files. Read in full: the
sheet side (`apps.ts`, `live.ts`, `visibility.ts`, `messages.ts`), the page host, the bot Worker, the game's music, and the
differences of each app from its original. Not read line by line: the parts of the apps that did not change.

**What this change does:** It moves the four apps from the sheet to pages of their own. The sheet shows each page in an
iframe after a press on Start, and the two talk with short messages.

## Must fix

1. **The app page jumps at a phone start** (`site/apps/castlesiege/main.ts`)
   - **What this is:** The game takes the keyboard focus when it starts.
   - **Problem:** `root.focus()` also scrolled the page by 10 px and cut off the menu row.
   - **Fix:** `focus({ preventScroll: true })`. **Fixed** in T6, with a test that fails on the old code.
   - **If we skip it:** Each phone visitor sees a cut menu.

## Should fix

2. **The focus ring can stay hidden** (`site/apps/host/page.ts`, `page.css`)
   - **What this is:** After a start by pointer the app shows no focus ring until the first key.
   - **Problem:** A Tab from the sheet into the app sends no key to the app, so a keyboard user saw no ring. Text fields
     also lost the ring that today's site shows.
   - **Fix:** Leaving the app ends the quiet state, and text fields always keep their ring. **Fixed** in T8, with a test.
   - **If we skip it:** A keyboard user cannot see where the focus is.

## Nice to have

3. **Host functions that no app uses** (`site/apps/host/os.d.ts`)
   - **What this is:** `argv`, `env`, `fs.readdir`, `ui.confirm` and `win.onResize`.
   - **Problem:** Only unit tests call them.
   - **Fix:** Delete them with their tests. **Not done:** the approved spec lists them (Research, item 2). Owner choice.
   - **If we skip it:** About 40 more lines to read. No effect for visitors.

Verdict: Ship, after the final checks. Lean: -40 lines possible.
Not checked: sound in real Safari; a real phone.
