// English quickstart. Static copy only; image names and captions go through esc().
import { esc } from './core/html';

/** Desktop Chrome in this environment, 2026-11-17. A flat grid, binary STL. Estimates. */
export const QS_LIMITS = {
  t100: '100,000 triangles, about 5 MB: import 0.5 s, picking immediate, plane fit 0.6 s',
  t500: '500,000 triangles, about 25 MB: import 1 s, plane fit 2.5 s',
  t1m: '1 million triangles, about 50 MB: plane fit 5 s',
  t2m: '2 million triangles, about 100 MB: import 3 s, plane fit 9 s',
  hardMB: '512',
  hardTris: '10.7 million',
  compressedMB: '200',
  recommend: '500,000 triangles (about 25 MB)',
  mobileNote: 'a quarter to a half',
};

function docSrc(file: string): string {
  const map = (globalThis as { __MW_DOCS?: Record<string, string> }).__MW_DOCS;
  return map?.[file] ?? `docs/${file}`;
}

const fig = (file: string, alt: string) =>
  `<figure class="doc-fig wide"><img src="${esc(docSrc(file))}" alt="${esc(alt)}" loading="lazy" onerror="this.parentElement.remove()"><figcaption>${esc(alt)}</figcaption></figure>`;

export function quickstartHtml(first: boolean): string {
  const L = QS_LIMITS;
  return `<nav class="qs-nav">
    <a href="#qs-1">1 Overview</a><a href="#qs-2">2 Import</a><a href="#qs-3">3 Features</a>
    <a href="#qs-4">4 Construct</a><a href="#qs-5">5 Distance/angle</a><a href="#qs-6">6 View</a>
    <a href="#qs-7">7 Tolerances</a><a href="#qs-8">8 Limits</a>
  </nav>
  ${first ? `<p class="note">This project is empty. You can open this guide again any time from <b>Quickstart</b>.</p>
    <p><label><input type="checkbox" id="qs-nomore" checked> Do not show this automatically again</label></p>` : ''}
  <h3 id="qs-1">1. Overview</h3>
  <p>MessWerk 3D measures a scanned polygon model in the browser: surfaces and geometry, features constructed from them, distances and angles, and tolerances. Everything stays on this computer. Nothing is uploaded.</p>
  ${fig('qs-ueberblick.webp', 'Layout: ribbon at the top, tree on the left, 3D view in the centre, properties below')}
  <ol>
    <li><b>Ribbon</b> at the top: import, feature type, distance, view, help.</li>
    <li><b>Tree</b> on the left: data object, features, controls, coordinate systems.</li>
    <li><b>3D view</b>: the mesh. Drag with the left button to orbit, the wheel to zoom, the middle button to pan. The cube jumps to a standard view.</li>
    <li><b>Properties</b> and the bar below show the selected feature, the point count, and ✓ to create it.</li>
  </ol>
  <h3 id="qs-2">2. Import a data object</h3>
  ${fig('qs-import.webp', 'Load a sample part or import your own STL file')}
  <ol>
    <li><b>Home › Import</b> opens an STL, PLY, or OBJ file (gzip is fine). The unit (mm, cm, m, inch) is suggested from the size.</li>
    <li><b>Home › Load sample</b> loads a shipped example: Form deviation demo or the Multi-Feature plate. The third card is a CAD surface model; CAD references are not part of this guide.</li>
    <li>The mesh appears as the data object in the tree. A project stores the mesh, features, and controls as .mw3d.</li>
  </ol>
  <h3 id="qs-3">3. Create features</h3>
  ${fig('qs-merkmal.webp', 'A plane from one click; the points used in the fit are coloured')}
  <ol>
    <li><b>Start › Features</b>: plane, cylinder, or circle. The method is Click &amp; grow.</li>
    <li>One click on the surface selects the connected region. Further clicks with Add region are added.</li>
    <li>Orange, or the feature colour, shows the points used in the fit. The bar shows point count, form, and standard deviation.</li>
    <li><b>✓</b> creates the feature. It then appears in the tree.</li>
  </ol>
  <h3 id="qs-4">4. Construct features</h3>
  ${fig('qs-konstruktion.webp', 'Midpoint constructed from two existing planes')}
  <ol>
    <li>Choose the feature type, then the method <b>Construction</b>.</li>
    <li>Pick the construction, for example intersection of a plane and a line, intersection of two planes, or midpoint of two features.</li>
    <li>Click the parents in the tree or in the view. The preview follows at once.</li>
    <li><b>✓</b> keeps it. If a parent changes, the construction is recomputed.</li>
  </ol>
  <h3 id="qs-5">5. Distances and angles</h3>
  ${fig('qs-abstand.webp', 'Distance between two features with the value shown in the view')}
  <ol>
    <li><b>Start › Distance</b> or <b>Angle</b>.</li>
    <li>Click the two features one after the other. The value appears in the view.</li>
    <li>In the dialog choose the component (3D, X, Y, Z) and, for an angle, the type (acute, 180−x, 360−x).</li>
    <li><b>✓</b> creates the feature. A control on it carries the nominal and the tolerance; the value in the view is the same number.</li>
  </ol>
  <h3 id="qs-6">6. View settings</h3>
  ${fig('qs-ansicht.webp', 'View menu with Hide back faces')}
  <ol>
    <li>The <b>cube</b> and <b>View</b> in the ribbon set iso, top, front, and the other directions. ⌖ centres the selection.</li>
    <li><b>⚙</b> on the view: transparency of the data object and of the CAD model, geometries, annotations, and mesh edges.</li>
    <li><b>Hide back faces</b> does not draw triangles whose back side faces the camera. A room scanned from the inside can be seen from outside. Off by default. The scan only. It is not saved into the measurement.</li>
    <li>With back faces hidden, a click hits the surface that is actually visible.</li>
  </ol>
  <h3 id="qs-7">7. Tolerances</h3>
  ${fig('qs-toleranz.webp', 'A control with nominal, tolerances, and IO or NIO status')}
  <ol>
    <li>Select a feature in the tree. In the dialog add a control, for example form, diameter, or distance.</li>
    <li><b>Nominal</b> is the target value. <b>Tol+</b> and <b>Tol−</b> are the deviations. Form uses a zone from 0 to t.</li>
    <li>The status is <b>IO</b> (inside) or <b>NIO</b> (outside), coloured in the table and on the feature.</li>
    <li>Options can turn on general tolerances from ISO 2768 / ISO 286. Otherwise the values are typed by hand.</li>
  </ol>
  <h3 id="qs-8">8. Limits and notes</h3>
  <p>The app runs entirely in the browser on this computer. Files are not uploaded.</p>
  <ul>
    <li><b>Comfortable</b>: ${esc(L.t100)}. ${esc(L.t500)} is still comfortable to use.</li>
    <li><b>Slower</b>, still usable: ${esc(L.t1m)}. ${esc(L.t2m)}. Picking stays fast; the fit takes longer because many points enter the regression.</li>
    <li><b>Hard limit</b>: an uncompressed STL, PLY, or OBJ over ${esc(L.hardMB)} MB is refused (about ${esc(L.hardTris)} triangles for a binary STL). A gzip file may be at most ${esc(L.compressedMB)} MB and must not expand beyond those ${esc(L.hardMB)} MB.</li>
    <li><b>Recommended maximum</b>: ${esc(L.recommend)}. Decimate the mesh above that.</li>
    <li><b>Phone</b>: noticeably lower, about ${esc(L.mobileNote)} of these amounts. Measure large scans on a desktop.</li>
  </ul>
  <p class="note">These steps were measured in desktop Chrome on a typical machine. They are estimates, not a guarantee for every device. CAD reference surfaces (STEP/IGES) are not described in this guide.</p>`;
}
