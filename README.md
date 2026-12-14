# RArgu OS

The personal site of Rodrigo Arguello at https://rargu.dev. It is one blueprint sheet that the visitor pans and
zooms. Each project is a live window on the sheet, and the visitor can drag, throw and pin the windows. A small panel
on the left gives the links (Resume, GitHub, LinkedIn, Email) and the list of windows.

The sheet has nine windows:

- **CastleSiege**: the owner's strategy game, with its real engine and bot.
- **Castle Wars**: a sprite viewer for the auto-battler art (work in progress).
- **Pentimento**: a scripted sketch (work in progress).
- **InstaCAD**: the AI-native mini-CAD, shown by a short recording of the real viewer with a reenacted agent chat
  (work in progress). The video loads only when the visitor presses Run.
- **Focused Web Crawler** and **Insider Trading**: demos with simulated data.
- **Paint**, **Music** (Tracker) and **Notes** (Writer): the quick tools.

The site is static. It has no server code, no accounts and no browser storage. Files that a visitor makes stay in
memory until the page reloads, or the visitor downloads them. The site's own code makes no third-party request.
Cloudflare adds its Web Analytics beacon at the edge (owner approval, spec 010 R9).

The source is public at https://github.com/RArgu/rargu-os.

The approved layout is the mock in [`docs/mockups/`](docs/mockups/README.md). The changes and their status are in
[`docs/specs/`](docs/specs/README.md). See [`docs/README.md`](docs/README.md) for the documentation map.

## Run it locally

Node 22.18 or newer is necessary (the build scripts are TypeScript that Node runs directly).

```bash
npm install
npm run dev
```

Then open the URL that Vite prints.

| Command | What it does |
|---|---|
| `npm run dev` | builds `resume.html`, then starts the Vite dev server |
| `npm run build` | builds `resume.html`, type-checks and builds the static site into `dist/` |
| `npm run preview` | serves `dist/` |
| `npm run lint` | ESLint and a Prettier check |
| `npm run format` | Prettier writes the formatting |
| `npm test` | unit tests (Vitest) |
| `npm run e2e` | end-to-end tests in Chromium, desktop and phone emulation (Playwright) |
| `npm run e2e:all` | the same tests in Chromium, Firefox and WebKit |
| `npm run e2e:routing` | redirect and 404 checks on a local `wrangler dev --local` of a new `dist/` (port 8799) |
| `npm run image` | builds `resume.html` from `content/resume.md` (`dev`, `build` and `test` run it for you) |
| `npm run gen:assets` | draws the app icons and the shared icons again |
| `npm run deploy` | builds and runs `wrangler deploy`. Gated: only with the owner's OK |
| `npm run deploy:live` | records the live version, deploys, runs the live checks, rolls back on a failure. Gated: only with the owner's OK |

The first e2e run needs the browsers: `npx playwright install chromium firefox webkit`. `resume.html` is a
generated file and is not committed.

## The new sheet (spec 017)

[Spec 017](docs/specs/017-new-sheet/spec.md) builds the new sheet in `site/` beside the live site. The sheet has no
edges, and its nine windows show still pictures. The new site is not deployed yet. Spec 020 will switch rargu.dev
to the new sheet.

| Command | What it does |
|---|---|
| `npm run site:page` | writes `site/index.html` from the template and content |
| `npm run site:dev` | writes the page and starts Vite. Restart it after a content change |
| `npm run site:build` | writes the page, type-checks, builds `dist-site/` and checks for email leaks and bundle size |
| `npm run site:preview` | serves `dist-site/` on port 4174 |
| `npm run site:e2e` | runs four Chromium projects, then `chromium-speed` times Go/no-go 3 |
| `npm run site:e2e:all` | adds Firefox and WebKit |

Both test commands start their own preview. Stop `npm run site:preview` first.

`node scripts/capture-stills.ts` captures light and dark stills from today's site (`npm run preview`, port 4173).
`node scripts/measure-phone.ts` measures frame times on the S22+ over USB with `npm run site:preview`.
Add `--dry` to run the measurement in desktop Chromium.

## How it is put together

```
index.html             the sheet page: overlay card, viewport, minimap
src/sheet/             the sheet: pan, zoom, minimap, window drag and throw, layout
src/sheet/demos/       the demo windows: Castle Wars, Pentimento, InstaCAD, crawler, insider
src/sheet/host/        the app host: runs a hosted app inside a sheet window
src/apps/castlesiege/  hosted app: CastleSiege (engine, bot, music)
src/apps/paint/        hosted app: Paint
src/apps/tracker/      hosted app: Tracker (the Music window)
src/apps/writer/       hosted app: Writer (the Notes window)
src/apps/lib/          helpers shared by the hosted apps (downloads, palette, Help and About)
src/apps/resume/       Markdown and frontmatter module for resume.html
src/apps/castlewars/   the Castle Wars sprite sheets (PNG and Aseprite JSON)
src/sdk/os.d.ts        the interface that the hosted apps are written against
src/ui/                tokens, base styles, menus and widgets that the hosted apps use
system/                read-only files for the hosted apps: themes, icons, songs, the demo song
content/               the owner's content (identity, resume, projects, work, writing)
public/                fonts, sheet images and the InstaCAD recording, _redirects, _headers, 404.html
scripts/               build plugins and generators (see below)
tests/unit, tests/e2e  Vitest and Playwright tests
```

The hosted apps load as lazy chunks when the visitor opens their window. The host gives each app a small `OS`
object and an in-memory filesystem that `scripts/host-resources.ts` fills from `system/`.

`scripts/`:

- `sheet-content.ts`: writes the overlay card and the project text into the page from `content/`.
- `host-chunks.ts`, `host-css.ts`, `host-resources.ts`: the app host's chunks, scoped CSS and files.
- `castlewars-frames.ts`: the Castle Wars frame data.
- `sheet-guard.ts`: fails the build if the sheet bundles old-OS code or a third-party URL.
- `build-resume-html.ts`: `resume.html`. `gen-icons.ts`: the icons. `deploy-live.ts`: the gated deploy.

## Change content

The site text about the owner is in `content/`:

- `identity.json`: name, title, tagline, links. The panel shows the links; the name, title and tagline are hidden
  in the panel (spec 015) but stay in the page title and metadata.
- `private/email.local.json`: the public email, kept out of git (spec 015 R9). Format:
  `{"emailParts": ["local", "domain"]}`. Each build machine needs its own copy. With no file the site builds with no
  Email link; a bad file fails the build. The address is never in the built files: the page joins the two parts at
  start-up. The e2e build uses `tests/fixtures/sheet-content/email.json` (`test@example.invalid`) instead.
- `projects/*.md`: one file for each project window. `scripts/sheet-content.ts` has the list and the order.
- `resume.md`: the resume. It becomes the static page `/resume`.

Edit a file, then run `npm run dev` to see the change.

## Tests

- `npm test`: the sheet (physics, gestures, visibility, content, the build guard), the app host (filesystem, `OS`
  object, windows, dialogs, shortcuts, CSS), the demos, Paint, Tracker, CastleSiege (engine, bot, session, music),
  themes, names and the deploy script.
- `npm run e2e`: builds the site and drives it in Chromium and phone emulation: pan and zoom, windows, the overlay
  card, each hosted app and demo, accessibility and performance checks.
- `npm run e2e:routing`: the `public/_redirects` rules and the 404 page.
- `E2E_BASE_URL=https://rargu.dev npx playwright test …` runs the e2e tests against the live site.
- Every build fails if the real email address is in its output (`noEmailLeak` in `scripts/check-no-email.ts`). To
  check by hand: `node scripts/check-no-email.ts dist README.md` prints `clean`, `LEAK` with file names, or `ERROR`;
  add `--tracked` to also scan every file git tracks.

## Deploy

The site is the Cloudflare Worker `rargu-devpage` with static assets and no script (`wrangler.jsonc`). `npm run
deploy` builds and runs `wrangler deploy`. It needs a `wrangler login` for the account. `npm run deploy:live` does
the same with live checks and an automatic rollback (`scripts/deploy-live.ts`).

**WARNING:** Run `npm run deploy` or `npm run deploy:live` only with the owner's OK (gate G-deploy in `AGENTS.md`).
Both change the live site.

The live check (`tests/e2e/sheet.spec.ts`, `@live`) allows only same-origin requests and the Cloudflare beacon
(`tests/e2e/cf-beacon.ts`). `www` goes to the apex by a zone rule outside this repo. `public/_redirects` sends `/next` and the old site's pages
to `/`. `public/404.html` answers unknown paths. `public/_headers` sets the cache for the hashed bundles. `npx
wrangler deployments list --name rargu-devpage` shows the versions. `npx wrangler rollback <version-id> --name
rargu-devpage` restores one.

## History

Before RArgu OS, this repo was DevPageOS, a browser OS with a kernel, a filesystem and a window server. Its code is
in the local git tag `devpageos-final`. Its docs are in `docs/archive/`, which is local only (not in the public
repo). The public repo starts on 2026-10-24 with the site files only (spec 010); the full earlier history is the
local branch `main-full-history`.

## Licenses

- Pixel Operator fonts: CC0 (`public/fonts/LICENSE.txt`).
- Instrument Sans: SIL Open Font License (`public/fonts/InstrumentSans-OFL.txt`).
- `marked`: MIT.
- Icons, sprites and songs were made for this project.
- CastleSiege's engine, bot and sprites are the owner's own, vendored from the CastleSiege repository
  (`src/apps/castlesiege/VENDOR.md`).
