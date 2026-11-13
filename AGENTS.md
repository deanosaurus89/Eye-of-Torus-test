# MessWerk 3D — agent notes

This Cursor Origin repository is the only source of truth. The former GitHub repository `deanosaurus89/messwerk-3d` is abandoned: the GitHub account is suspended, and by the owner's decision nothing is pushed to GitHub. Do not add a GitHub remote, do not push a `gh-pages` branch, and do not keep a parallel GitHub copy.

## Hosting

Hosting is being moved off GitHub Pages. A future host (for example Vercel) should serve the Vite build at the domain root. `npm run build` uses base `/`. Override with `VITE_BASE` (trailing slash), for example `VITE_BASE=./` when asset URLs must stay relative. The old `PAGES_BASE` variable is still read only if `VITE_BASE` is unset; do not set it for GitHub Pages.

`deploy.sh` is still in the tree. Its GitHub Pages steps (version bump, commit, push to `main`, build with `/messwerk-3d/`, force-push of `dist/` to `gh-pages` on `github.com/deanosaurus89/messwerk-3d`) are kept so that logic is not deleted without a record, and the script exits before any of them run. Deploy via GitHub Pages is retired. Do not re-enable that script. Connecting the new host is a separate step and is not done in this repository yet.

## One topic per release

Each release has one topic, and there is at most one release per day. A cleanup may share that release only when Martin has already approved the extra topic for the same version.

## Reference values

`e2e/baseline/model-lock.json`, `e2e/baseline/model-lock-0.27.json`, and `e2e/baseline/model-lock-0.27.mw3d` are locked. Do not reset or re-baseline them unless Martin has explicitly said yes. If a change would need a new baseline, stop and report. Do not pass `--baseline` to `e2e/model-lock.mjs`. Distance and angle annotation layout is display-only: it must not change those reference values.

## Tests

- `npm test` — vitest for `src/core` and the release checks under `tests/`. These must stay green.
- `npm run build`, then `node e2e/model-lock.mjs` — behaviour lock (desktop and iPhone). Must match the committed baselines with no edits to those files.
- `node e2e/<script>.mjs` — Playwright checks against `dist`. New behaviour gets a new script; it does not rewrite an old baseline.

## Architecture

`src/main.ts` is the entry. It loads the UI modules and re-exports `registerDialog`. The former single file is split under `src/app/`. Behaviour is shared through the `MW` object (`src/app/mw.ts`): section modules assign functions, `boot.ts` assigns state and wires the DOM. `mw-fns.ts` is the type surface of that object. `state.ts` is the application state. `types.ts` holds the UI types.

| Module | Role |
|---|---|
| `boot.ts` | Startup, preferences, DOM event wiring |
| `geomdraw.ts` | Trim and analytic display caches |
| `chrome.ts` | Status line, toast, busy indicator |
| `ribbon.ts` | Ribbon and how a create mode starts |
| `samples.ts` | Load-sample dialog |
| `pointer.ts` | Pointer, brush, navigation pause |
| `hover.ts` | Live auxiliary-plane and nominal hover |
| `modebar.ts` | Creation panel (action bar) |
| `preview.ts` | Preview, commit, refit |
| `distance.ts` | Distance features and dimension geometry |
| `analyze.ts` | Color map, axis view, derive |
| `select.ts` | Selection helpers |
| `datums.ts` | Datums, TED, material condition |
| `tolui.ts` | ISO 2768 / ISO 286 in the UI |
| `reportui.ts` | Reports |
| `phone.ts` | Phone panel toggles |
| `render.ts` | Tree, dialog, controls table, scene, labels |
| `viewnav.ts` | Center on a feature |
| `viewmenu.ts` | View gear and options |
| `contextmenu.ts` | Right-click / long-press menus |
| `projectio.ts` | Save, load, autosave |
| `help.ts` | Help and documentation |
| `training.ts` | Datum training tour |
| `polyeditui.ts` | Polygon edit tools |
| `curvenet.ts` | Curve network |
| `csysui.ts` | Coordinate systems |
| `constructui.ts` | Constructed features, including angles |

`src/core/` is the DOM-free geometry kernel and is what vitest covers. `src/viewer.ts` is the three.js scene. In-app help images are `public/docs/`. Sample parts the app loads are `public/samples/`. Scans used only by tests live under `tests/fixtures/samples/`. On `main`, `e2e/`, `tests/`, `scripts/`, and the large fixture `*.stl.gz` files stay committed. The Cursor publish pack does not honor `.cursorignore` for tracked files, so the publish branch drops `e2e/`, `tests/`, and `scripts/` (plus those STLs) from the git index only — leaving them on disk for local vitest/Playwright. Do not merge those index deletions into `main`. Vitest skips mesh cases when the fixtures are absent.

Screenshots written by Playwright (`docs/*.png`, `docs/*.jpg`) are local output and are gitignored. Do not commit them.
