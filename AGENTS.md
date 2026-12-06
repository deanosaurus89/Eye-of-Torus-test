# Eye of Torus — agent notes

All UI text and documentation is English only.

This Cursor Origin repository is the only source of truth. The former GitHub repository `deanosaurus89/messwerk-3d` is abandoned: the GitHub account is suspended, and by the owner's decision nothing is pushed to GitHub. Do not add a GitHub remote, do not push a `gh-pages` branch, and do not keep a parallel GitHub copy.

## Hosting

Hosting is being moved off GitHub Pages. A future host (for example Vercel) should serve the Vite build at the domain root. `npm run build` uses base `/`. Override with `VITE_BASE` (trailing slash), for example `VITE_BASE=./` when asset URLs must stay relative. The old `PAGES_BASE` variable is still read only if `VITE_BASE` is unset; do not set it for GitHub Pages.

`deploy.sh` was removed. It only exited before the old GitHub Pages steps (version bump, push to `main`, build with `/messwerk-3d/`, force-push of `dist/` to `gh-pages`). Do not add that script back. Connecting a host is a separate step and is not done in this repository yet. The tester checklist is `e2e/test-checklist.html`. Help opens that page.

## One topic per release

Each release has one topic, and there is at most one release per day. A cleanup may share that release only when Martin has already approved the extra topic for the same version.

## Reference values

`e2e/baseline/model-lock.json`, `e2e/baseline/model-lock-0.27.json`, and `e2e/baseline/model-lock-0.27.mw3d` are locked. Do not reset or re-baseline them unless Martin has explicitly said yes. If a change would need a new baseline, stop and report. Do not pass `--baseline` to `e2e/model-lock.mjs`. Distance and angle annotation layout is display-only: it must not change those reference values.

## Tests

- `npm test` — vitest for `src/core` and the release checks under `tests/`. These must stay green.
- `npm run build`, then `node e2e/model-lock.mjs` — behaviour lock (desktop and iPhone). Must match the committed baselines with no edits to those files.
- `node e2e/<script>.mjs` — Playwright checks against `dist`. New behaviour gets a new script; it does not rewrite an old baseline.

## Cloud agent environment

No secrets. Nothing in this repository needs a dashboard secret.

`.cursor/environment.json` installs dependencies once per environment build. There is no `start` command and no dev server: the e2e scripts start their own static server against `dist`.

Install, the same command as `install` in that file:

```bash
npm ci && npx playwright install --with-deps chrome
```

The e2e scripts launch Playwright with `channel: 'chrome'` (system Google Chrome), headless, using SwiftShader. That install command puts Google Chrome and its libraries on the machine. Bundled Chromium does not satisfy `channel: 'chrome'`.

After install, from the repository root:

| Command | Expected result |
|---|---|
| `npm run build` | `tsc` and the Vite build succeed. Writes `dist/`. |
| `npm test` | Vitest. Must stay green. |
| `npm run build:offline` | Single HTML plus zip, no OpenCascade wasm and no CAD sample. Do not commit the zip. |
| `node e2e/release060-check.mjs` | Prints `release060: OK`. Needs `dist/` and `beispielteil.stl.gz`. |
| `node e2e/interior-check.mjs` | Prints `interior: OK`. |
| `node e2e/quickstart-scroll.mjs` | Prints `quickstart-scroll: OK`. |
| `node e2e/model-lock.mjs` | Desktop and iPhone roundtrips identical, and the 0.27 project file loads identically. The only baseline difference is the known cone: control 13 measured `61.921458` against `61.92190267`, feature 7 fit fields, `n` `1977` against `1963`. Do not pass `--baseline`. Needs `dist/` and `beispielteil.stl.gz`. |
| `BENCH=1 npx vitest run tests/bench-large.test.ts --disableConsoleIntercept` | Times STL import, colour smoothing, best fit, shell join, a cached alignment switch (trim cache, no colour-map base64, no GPU upload), a synthetic STEP import (OpenCascade init reported separately from read and tessellation) and, with `BENCH_FULL=1`, a full-resolution distance query. `BENCH_STL` and `BENCH_STEP` point at local files. `BENCH_TRIS` sets the generated STL size (default 1,000,000). `BENCH_CAD_BOXES` sets how many boxes go into the synthetic STEP (default 400, about 2,400 faces). Generated files stay in `/tmp` and are not committed. |

`tests/fixtures/step/mini.stp` is a tiny tracked STEP box used by the CAD check. `beispielteil.stl.gz`, `multifeature.stl.gz` and `inseldemo.stl.gz` are tracked under `tests/fixtures/samples/` for tests only. Load sample and `public/samples` stay the form demo. `pruefplatte.stl.gz`, `freiform.stl.gz` and `flansch.stl.gz` stay gitignored in that folder. The browser checks look in `tests/fixtures/samples/`, then under `public/samples/`. Vitest skips a case when its mesh is absent, and the browser checks print a skip line and exit 0. Martin's private scans stay in `tests/fixtures/real/` and `private-testdata/`, which are gitignored. Do not add those private scans, or any reduced copy of them.

A saved Cloud Agent environment uses this file only when its environment.json location points at `.cursor/environment.json`. After that, trigger a Build from `main` and make that Build active. New agents then start from the Build and do not re-run install.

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

`src/core/` is the DOM-free geometry kernel and is what vitest covers. `src/viewer.ts` is the three.js scene. In-app help images are `public/docs/`. Sample parts the app loads are `public/samples/` (formdemo only). `beispielteil.stl.gz`, `multifeature.stl.gz` and `inseldemo.stl.gz` under `tests/fixtures/samples/` are tracked for tests only. Other `*.stl.gz` files in that folder stay gitignored. Martin's private scans stay in `tests/fixtures/real/` and `private-testdata/`, which are gitignored. Do not add those private scans, or any reduced copy of them.

Screenshots written by Playwright (`docs/*.png`, `docs/*.jpg`) are local output and are gitignored. Do not commit them.
