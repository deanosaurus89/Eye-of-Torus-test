# Eye of Torus

Browser app for inspecting a scanned polygon model: features, constructions, distances and angles, and tolerances. The measurement runs in the browser. Files stay on this computer.

This Cursor Origin repository is the only source. The former GitHub repository is abandoned. Do not publish a GitHub Pages copy.

## Run

```bash
npm install
npm run dev
```

Production build (OpenCascade is included and loaded from this origin on the first CAD import):

```bash
npm run build
npm run preview
```

`npm test` runs the geometry tests. `node e2e/model-lock.mjs` checks the locked reference values. Do not pass `--baseline`.

## Offline test file

`npm run build:offline` writes one HTML file that opens from the file system, without a server and without OpenCascade. CAD import is temporarily unavailable in that file. The regular web build is unchanged and still includes OpenCascade. The HTML and the zip are build output; they are not committed.

## Quickstart

Home and Help open the Quickstart in its own window. It covers import, Smart Detect (the recognised type, and a circle in the plane you selected), constructions, distances and angles, coordinate systems, Hide back faces, tolerances including theoretically exact dimensions without a CAD model, size limits, torus, triangle reduction, editing a coordinate system, and fitting a surface to brushed points.

## Samples

**Home › Load sample** offers three parts: Form deviation demo (also the first-start part), Multi-Feature plate, and a CAD surface model. They live in `public/samples/`. Other meshes used only by tests stay in `tests/fixtures/samples/` and are not in git.

## Project file

**Home › Save project** writes `.mw3d` (a zip of `project.json` plus the mesh). Autosave uses IndexedDB.
