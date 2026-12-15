# Spec 018: ponytail-review of the implementation

- Reviewer: Claude (lead), 2026-12-14. Range `0b2ff3e..b1a8b86`, branch `spec-018-demos`.
- Load assumed: one visitor's browser; five demos on one page (`README.md`, static site).

What this change does: The new sheet now loads five live demos (Castle Wars, Pentimento, InstaCAD, Crawler,
Insider) in their project windows. A small frame (`site/src/demos/index.ts`) loads each demo after the page `load`
event when its window comes near the view, runs it only while it is seen, and shows Retry when a load fails. The
build makes each demo its own chunk and writes the hashed URLs into the page.

Looks good. Ship. (Superseded: the Codex review, `spec-018-impl-review-codex.md`, found defects this review missed: a shared chunk that Retry cannot refetch, hidden controls in the focus trap, descriptions only in templates, a PNG check gap, a layout write on a tick. This review read the demos but not `expand.ts`, the build output or the tests in depth.)

Checked (**observed**, by reading the code):
- Frame (`index.ts`): one load per window (`tries` guard), Retry with fresh URLs, unmount on abort and on a failed
  mount, same-origin check on every asset URL, the seen rule from window data and the camera (no layout read).
- Each demo: timers cleared on hide and unmount; every listener uses the demo's `AbortSignal`; layout is read only on
  mount, in `ResizeObserver` callbacks and on a theme change (Insider `getComputedStyle`, `insider.ts:34`, on mount
  and on the `prefers-color-scheme` change; the site has no manual theme switch, `site/src/site.css:66`).
- Reduced motion: every demo listens to the `motion.ts` query and jumps to its end state.
- Build: `linkDemos` (`site/checks.ts`) and the Castle Wars `--check` step fail the build on a missing or stale input.
- Tests: T5 covers the size limit in the browser, touch, keyboard, loading speed and the throttled pan (build-T5).

Not checked: behavior on a real phone (spec 020 S22+ run) and in Firefox and WebKit (the site e2e runs Chromium only).
