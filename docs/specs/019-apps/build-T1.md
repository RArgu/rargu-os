# 019 T1 build report

| Provenance | Value |
| --- | --- |
| Agent | Codex |
| Model | gpt-6.3-astra (builder assignment in `tasks.md:5`) |
| Date | 2026-12-14 |
| Branch and base commit | `spec-019-apps` at `beb57aa` |
| Machine | Owner's Windows PC, PowerShell, Node v24.15.0 |

**Observed** — TypeScript, ESLint, Prettier and two direct Node checks passed. The changes are uncommitted.

**Unverified** — T1 stays unchecked. The lead runs the build and the test suites under `docs/specs/019-apps/tasks.md:3-18`.
The byte counts below are from a fixture. They do not measure the Notes build.

## Changes and tests

**Observed** with `Get-Content`, `Select-String` and `git diff`. App paths in this table start at `site/apps/`.

| Part | Change |
| --- | --- |
| Entry | `site/vite.config.ts:17-24` adds `notes/index.html:1-11` as a static input. `notes/page.ts:1-5` starts Writer. Its identity comes from `src/apps/writer/manifest.json:2-4`. No plugin or live code import. |
| One app | `host/os.d.ts:1-115` trims the SDK. `host/page.ts:15-62,81-127` builds the window, menu and OS. It uses pid 1, empty arguments, `DISPLAY: "sheet"` and desktop layout. A close callback can veto Close. Accepted Close sends terminate and reloads on the next task so a Save click can run first. |
| Start and exit | `host/page.ts:119-141` blurs the active control on `ui.leave()`. After `main`, the HTML element gets `data-state="ready"`. A throw ends the app, sets `data-state="failed"` and `data-error`, and shows an alert. |
| Size | `host/page.ts:64-81` and `host/page.css:1-55` fill the page. The minimum client size is 420 × 327. A narrow page scales the main area and the native dialog by the same factor. A short page can scroll vertically. |
| Writer | `notes/main.ts:25-179,182-352,355-403` keeps the editor, file limits, Find, Replace, menus, status and dirty check. Escape closes Find even after a match sends focus to the text. The next Escape calls the host. `lib/open.ts:20-98` shares settings, names, About and the save question. |
| Dialogs | `host/dialogs.ts:8-49,51-74,76-148` opens a native modal, returns focus, sizes child windows and honors a veto. Escape or × resolves an alert, returns false for confirm, the last index for choose and null for prompt. `host/page.css:73-143` keeps the focus rings and panel styles. |
| Menus | `host/menubar.ts:6-93` and `host/shortcuts.ts:19-58` run shortcuts after the app's key handler. `ui/menu.ts:44-75,95-119,164-219` places menus in the last open dialog or the main area. Each Escape closes one level. Placement uses the root's scale. |
| Files | `host/memfs.ts:9-46,50-166` creates fresh memory per page. It keeps the 8 MiB file limit and 50 MiB quota. `host/files.ts:16-40,43-108` clicks the picker from the visitor's action and puts imports in `~/Imports`. Save As uses a leaf name in `~/Downloads`. Each document write offers its bytes through a download and the latest link. Replacing or dismissing the link releases its URL. |
| Appearance | `host/styles.ts:1-42` loads the two local themes. It applies the palette and roles, sends `sys:theme` and updates `data-motion`. `ui/tokens.css:1-81` uses the shared fonts, 1 px units and 16 px text. `ui/base.css:1-361` keeps the controls. `notes/styles.css:1-55` keeps yellow paper in both schemes, as in `src/sheet/sheet.css:702-741`. |
| Helpers | `ui/dom.ts:1-56` and `ui/widgets.ts:1-34` keep the element and button helpers. `ui/icons.ts:1-29` maps the 14 desktop icons to local URLs. Five black glyphs use the text color as a mask. Multicolor icons keep their art. Notes uses CSS checkmarks and arrows. |
| Build limit | `site/checks.ts:72-145` walks static JS, CSS, imports and preloads once per entry. The sheet keeps the same 27 KiB check and gzip settings. Each app has its own 45 KiB limit at gzip level 9 (`spec.md:243-245`). A failed check uses the existing build rejection path. |

**Derived** — `site/src/layout.ts:98-104` gives Notes 424 px outer width and 327 px client height.
Subtract the two 2 px borders in `site/src/site.css:213-219` to get 420 px. The sheet supplies the corner fold (`site/src/site.css:490-500`).

## Assumption 2. Calls in the four apps

**Observed** with `Get-ChildItem -Recurse`, `Select-String` and `Get-Content`. The following short names refer to the original files.
W is `src/apps/writer/main.ts`, P is `src/apps/paint/main.ts`, T is `src/apps/tracker/main.ts` and C is `src/apps/castlesiege/main.ts`.
L is `src/apps/lib/open.ts`. Numbers after a letter are line numbers in that file.

| OS member | Call or read |
| --- | --- |
| `app.id`, `app.name`, `app.version`, `pid` | L:27,42,59,65-70. P:1164 also uses pid for a radio group. |
| `argv`, `env.DISPLAY_POLICY` | Arguments at W:26-27, P:142, T:1295, C:1136. Policy at P:170,687, T:100, C:96. `env.DISPLAY` is the sheet marker from `src/sheet/host/os.ts:212-216`. |
| `fs.readFile`, `fs.stat` | Bytes at P:1060. Stat at W:126, P:1058. |
| `fs.readText` | W:130, P:395, T:553, C:941, L:27, `src/apps/tracker/engine.ts:983` and `src/apps/lib/palette.ts:28`. |
| `fs.writeFile` | W:150, P:1098,1224, T:567,653, C:924, L:41. |
| `fs.readdir`, `fs.mkdir`, `fs.resolve` | List at T:535. Make at P:1115, C:916, L:40. Resolve at W:131,151, P:1082,1099, T:555,568, C:1136. |
| `ui.createWindow` | Main title at W:34, P:181, T:138, C:95. Modal child title, fixed width and height at P:1147-1155 and C:813-819. Paint also gives minimum dimensions. |
| `ui.alert`, `ui.choose`, `ui.prompt` | Alerts at W:137,156, P:1088, T:558, C:949 and L:69. Choose at L:91-97. Prompt at T:717-718. |
| `ui.notify` | W:224,255,258,265, T:397, C:622. |
| `ui.openFile`, `ui.saveFile` | Open at W:180, P:1134, T:596, C:938. Save at W:165, P:1120, T:582,636, C:917. |
| `proc.onSignal`, `proc.spawn` | Signal at W:456, P:1317, T:1288 and C:1123. Only W:188 calls spawn. See the proof below. |
| `bus.subscribe("sys:theme")`, `sys.theme.get` | Subscribe at P:1320 and C:1094. Read at P:395 and `src/apps/lib/palette.ts:28`. |
| `sys.openExternal`, `log` | Open at C:1081. Log at L:46 and `src/apps/castlesiege/music.ts:32`. |
| `win.root`, `win.setTitle`, `win.setMenu` | Root at W:86, P:387, T:142, C:198,234. Title at W:107, P:682, T:1092. Menu at W:279, P:1236, T:1103, C:1088. |
| `win.onClose`, `win.close` | Register at W:438, P:1305, T:1270, C:1119. Close at W:294,448, P:1251,1311, T:1119,1280. |
| `win.onFocus`, `win.onResize` | Focus at W:453, T:1265, C:1124. Resize at P:1304 and T:1259. |
| Child `root`, `close`, `onClose` | P:1161,1197-1204 and C:882-909. |

**Observed** — No call in these apps or their shared helpers uses `win.focus`, `win.setSize`, `win.setPosition` or `ui.confirm`.
The focus calls act on DOM elements. T1 keeps `confirm` for the required Escape result in `docs/specs/002-app-host/spec.md:54-55`.
The new `ui.leave` replaces W:393-424 at `site/apps/notes/main.ts:355-363`.

### DOM helpers outside the OS

| Caller | Original helpers and direct DOM use |
| --- | --- |
| Writer | W:4-5 uses `h` and `button`. W:204-237,263-276,393-424,453-454 uses selection, focus, `execCommand`, clipboard text and the old window region. |
| Paint | P:6-14,222,337-385,648,1147-1204 uses `h`, `scale`, `u`, `icon`, `button`, `bottomBar`, `checkbox`, `radioGroup` and `segmented`. It measures its canvas area and focuses the checked input. |
| Music | T:5-7,666-675,755,1257-1297 uses `h`, `contextMenu`, `bottomBar`, `button`, `stepper`, grid focus and `document.fonts`. `src/apps/tracker/parts.ts:3-4,394-434` also uses `Child`, `segmented`, `slider` and `syncSlider`. |
| CastleSiege | C:6-11,85,231-259,849-909,1094-1135 uses `h`, `scale`, `bottomBar`, `button`, `radioGroup`, `popupMenu`, `closeMenus`, focus and `ResizeObserver`. `src/apps/castlesiege/art.ts:4` uses `bitmapUrl` from `src/apps/lib/palette.ts:58-71` to draw on canvas. |
| Shared | `src/ui/dom.ts:17-52,59-70,80-86` supplies `h` with `append`, units, scale and the old overlay root. `src/ui/menu.ts:53,271,347-355` uses that root for menus. `src/ui/widgets.ts:15-35` can call `icon` from `src/ui/icons.ts:16-50`. |

### Why Writer cannot spawn on the sheet

**Observed** — `src/sheet/main.ts:230-234` names the four production apps.
`src/sheet/host/load.ts:41-57,157,209,261,370,385-393` starts with empty arguments and clears them on Close.
Only spawn can supply other arguments. The host copies them at `src/sheet/host/os.ts:212-216`.
Fixture apps such as `tests/fixtures/host/apps/fx-spawn/main.ts:15` run only in the e2e build.
The only production spawn in these apps or their helpers is W:188. It passes no arguments.
W:26-27 requires `--readonly` to reach it. Open at W:178-185 loads a file into the current editor.

**Derived** — No first start can set the flag or a start path. No later start can introduce either.
T1 removes the read-only controls, start path and spawn branch from the copy.

## R2.b. Notes controls and expected results

**Observed** — The reference is W:34-110,119-267,271-386,426-461 and L:63-75,85-98.
The old browser cases are `tests/e2e/quick-tools-notes.spec.ts:63-157,236-373` and `tests/e2e/host-files.spec.ts:76,115,145,174,211,378`.
The last column gives lines in `tests/site-e2e/notes.spec.ts`. These are expected results, pending browser execution.
Ctrl also accepts Command. Native editing keys stay with text fields (`tests/unit/site/app-host.test.ts:370-406`).

| Control and shortcut | Expected result | New test lines |
| --- | --- | --- |
| Text, typing and Enter | Start empty with the caret in Text. Show line, column, character count, modified status and a star in the title after editing. | 73-134 |
| Tab in Text, Escape, click | Insert two spaces. Escape leaves Text when no other level is open. A click permits typing again. | 397-425 |
| File, Edit, View, Help | Show the four menus in order with their item names and shortcuts. Down opens a menu. Right changes headers. Down and Enter choose an item. | 161-204 |
| File → New | Ask if dirty. Cancel keeps the text. Don't save clears the name, text and star. | 492-506 |
| File → Open… · Ctrl+O | Offer .md, .txt, .json, .js, .trk and .log. Ask first if dirty. Cancel keeps the draft. Save first downloads the draft. Load the chosen text under its own name. | 233-365 |
| Picker, Open errors, OK | Accept 1 MiB and plain text with invalid JSON. Refuse larger files with an alert. OK returns to the unchanged editor. | 305-365 |
| File → Save · Ctrl+S | Prompt on first save. Reuse the file name on later saves. Download the current bytes and clear the star. Refuse over 1 MiB in UTF-8. | 206-269,306-346 |
| File → Save As… · File name, OK, Cancel, Escape | Select the proposed name, initially `untitled.txt`. OK saves under the entered name. Cancel or Escape returns without saving. | 25-31,119-126,229-269,427-459,492-529 |
| Download link, Enter, Dismiss download | Offer the last saved bytes even when automatic download is blocked. A click or Enter downloads them. Dismiss removes the link. | 206-228,366-396 |
| File → Close | Reload a clean page with fresh settings. Ask before losing changes. | 460-545 |
| Save, Don't save, Cancel | Save must succeed before the action continues. A canceled name keeps the draft. Don't save continues. Cancel stops the action. | 271-304,492-545 |
| Edit → Undo · Ctrl+Z | Remove the last insertion. | 547-591 |
| Edit → Redo · Ctrl+Y | Restore it. | 547-591 |
| Edit → Cut · Ctrl+X | Send the selection to the cut event and remove it. | 547-591 |
| Edit → Copy · Ctrl+C | Send the selection to the copy event and keep it. | 547-591 |
| Edit → Paste · Ctrl+V | Insert clipboard text and mark the note modified. | 547-591 |
| Edit → Find… · Ctrl+F | Focus Find and hide the replacement controls. | 427-459,593-612 |
| Edit → Replace… · Ctrl+H | Show Find and Replace with. Use selected single-line text as the search text. | 593-642 |
| Edit → Select All · Ctrl+A | Select all the text. | 547-591 |
| Find, Next, Enter | Select the next match regardless of case. Wrap at the end. Report a miss without changing text. | 593-642 |
| Prev, Shift+Enter | Select the preceding match. | 593-614 |
| Replace with, Replace | Replace the selected match and select the next match. | 613-624 |
| All | Replace all matches with literal text. Report the count. | 623-642 |
| Find bar × or Escape | Hide the bar and focus Text. An open Save As consumes the first Escape. | 427-459,593-642 |
| View → Word wrap | Toggle wrapping and its checkmark. Settings writes make no download. | 460-490 |
| View → Font size → 1x, 2x | Show the selected size with a checkmark. Use 16 or 32 px. Escape closes Font size, then View, then leaves Text. | 127-134,397-425,460-490 |
| Help → About Notes, OK, × | Show Notes 1.0.0 and pid 1. Focus OK. OK or × closes the dialog and returns focus. | 178-204 |

### Other tests

**Observed** — `tests/unit/site/app-host.test.ts` names the old tests in each group or case.

| Source in `tests/unit/` | New lines and checks |
| --- | --- |
| `host-fs.test.ts` | 29-237 cover document paths, error codes, quota, fresh files, concurrent writes, activation, link bytes, names and picker events. The focus grace case advances a fake clock. |
| `host-dialogs.test.ts` | 238-358 cover cancellation results, Enter, sizes, focus, veto and nested menus in the top dialog. Two menu Escapes leave the dialog open. A cancel event closes it. |
| `host-shortcuts.test.ts`, `menu-placement.test.ts` | 370-430 cover disabled branches, native keys, Command, a scaled root and edge limits. |
| `host-window.test.ts` | 441-529 cover the main root, title, focus, size, close veto, handled keys, theme event and failed start with one signal. |
| `site/checks.test.ts` and new cases | 432-439 check black and colored icons. 531 onward checks both size limits, relative CSS imports, shared files, module preloads and lazy imports. |

**Observed** — `tests/site-e2e/notes.spec.ts:73-159` checks the direct page at 1280 × 800, 390 × 844 and a short height.
Lines 206-396 cover R12.a. Lines 644 onward port the scheme and motion cases from `tests/e2e/host-styles.spec.ts:393,424,540`.
They check the roles, focus color, yellow paper and unsaved work. The tests wait for events, ready state or visible results.

## Commands and results

**Observed** — I used `$env:npm_config_offline = 'true'` and `$env:DPOS_EMAIL = 'tests/fixtures/sheet-content/email.json'` for project checks.

| Command | Result |
| --- | --- |
| `git status --short --branch`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | Clean start on `spec-019-apps` at `beb57aa`. Git warned that the global ignore file was unreadable. Only T1 paths changed. |
| `Get-Content`, `Get-ChildItem`, `Select-String`, `git diff`, `git diff --no-index` | Read the instructions, contract, old code and tests. Compared the copies and the build changes. Used PowerShell search because `rg` was unavailable. |
| `node --version`, `node --input-type=module` | Node v24.15.0. Copied the selected sources. Byte comparisons passed for the 14 PNG files in `site/apps/ui/icons/` and the two themes in `site/apps/host/` against `system/usr/share/icons/` and `system/etc/themes/`. |
| `npx.cmd tsc --noEmit` | Exit 0 on the final code. Two earlier unit test errors needed button element types. |
| `npx.cmd eslint site/apps site/vite.config.ts site/checks.ts tests/unit/site/app-host.test.ts --ext .ts --max-warnings 0` | First run found an inner declaration. Moved the overloads into the window factory. The full lint passed after the fix. |
| `npx.cmd prettier --write` on the changed TS, HTML and CSS, then `npm.cmd run lint` and `npx.cmd prettier --check site/apps/notes/index.html` | Exit 0. The full lint runs ESLint with zero warnings allowed and Prettier in check mode (`package.json:21`). The separate HTML check passed. |
| `node --input-type=module` with TypeScript and jsdom | Passed startup, editing, Save, canceled Close, Find and nested menus. Used replacements for native dialogs, the icon URL map, media queries and downloads. |
| `node --input-type=module` with `checkSize` and `checkBuild` from `site/checks.ts` | Passed. The sheet fixture stayed at 16,858 bytes gzip. The app fixture passed at 33,833 bytes. Adding an imported stylesheet raised it to 50,641 bytes and failed the build check as expected. |
| `git diff --check` and `git diff --exit-code -- src site/src scripts` | Exit 0. No tracked whitespace errors or edits to those trees. |
| `node --input-type=module` with a file and line check | All 167 source references checked against file lengths were in range. The 25 changed TS, CSS, HTML and Markdown files had no trailing whitespace. |

**Unverified** — I did not run esbuild, Vite, Vitest, Playwright, a fresh build, browser measurements or a visual comparison.
The task assigns those checks to the lead. The browser tests observe copy and cut events and supply fixed text for clipboard reads.
Native focus, picker activation, real downloads and the order of Save and reload still need browser results.

## Deviations

**Observed** — The direct page uses pid 1 for About and a blur for leave. The original Quick tools activation and the sheet's
Tab and Shift+Tab stops need the iframe in T2 and T3 (`tasks.md:19-28`). Notes has no menu inside a dialog.
The unit case at `tests/unit/site/app-host.test.ts:332-358` covers that combination. The real New Game menu belongs to T6.

## Worked around

**Observed** — jsdom lacks native dialog methods. The unit tests replace them only in the dialog group
(`tests/unit/site/app-host.test.ts:238-265`). The browser test checks `:modal` and blocked focus (`tests/site-e2e/notes.spec.ts:119-126,427-459`).
The blocked download case cancels the automatic click in the test page and verifies the real link bytes (`tests/site-e2e/notes.spec.ts:366-396`).

## Hindsight

**Derived** — A search for direct calls alone misses the save decision in L:91-97 and the theme read in `src/apps/lib/palette.ts:28`.
Following the returned window also separates the callbacks the apps need from the unused window methods.

## Handoff

- **Observed** — T1 files are `site/apps/{host,ui,lib,notes}/`, `site/vite.config.ts`, `site/checks.ts`, `tests/unit/site/app-host.test.ts`, `tests/site-e2e/notes.spec.ts` and this report. No commit, push or deploy.
- **Observed** — T2 can use `host/page.ts:26-34,84-88,128-140` for title, Close and start results. T3 can connect `ui.leave` at `host/page.ts:119-124`. Add the other apps' widgets, context menu and songs with their consumers.
- **Unverified** — Claude reviews the diff and new files, then runs `npm run lint`, `npm test`, `npm run site:build` and `npm run site:e2e:all`. Run `npm run e2e` for shared changes. Record the actual sizes and browser results before checking T1 (`tasks.md:3-18`).

## Lead verification (Claude, 2026-12-15)

- **observed** Lint passes. Unit tests: 69 files; one new test failed (it compared byte arrays of two JavaScript
  realms), fixed in the test. All site unit tests pass (107).
- **observed** `site:build`: the Notes page loads 12.8 kB gzip (limit 45 KiB); the sheet 13.1 kB static, 21,319 bytes
  before the first input (limit 27 KiB).
- **observed** `site:e2e:all` first run: 14 failed, three causes.
  1. A real defect in Chromium: after a dialog closed, the text had the focus but typing did nothing until a click. A
     plain page shows the same with `dialog.close()`. Fix: remove the dialog without `close()` (`host/dialogs.ts`).
  2. Two HTML pages made Vite split its preload polyfill into one more request. Fix: `modulePreload.polyfill: false`.
  3. The list of shipped files did not know `apps/` and the app icons. The list now names them.
- **observed** Last full run: 1,052 passed, 232 skipped, 6 failed (only cause 3, the icons). After that test fix, the
  page, request and Notes tests pass in Chromium, Firefox and WebKit, and the demo speed test passes.
- The old `npm run e2e` was not run: T1 changes no file that the live site uses. T8 runs it.
