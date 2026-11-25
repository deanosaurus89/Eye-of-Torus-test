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
  `<figure class="doc-fig wide"><img src="${esc(docSrc(file))}" alt="${esc(alt)}" onerror="this.parentElement.remove()"><figcaption>${esc(alt)}</figcaption></figure>`;

export function quickstartHtml(first: boolean): string {
  const L = QS_LIMITS;
  return `<nav class="qs-nav">
    <a href="#qs-1">1 Overview</a><a href="#qs-2">2 Import</a><a href="#qs-3">3 Features</a>
    <a href="#qs-4">4 Construct</a><a href="#qs-5">5 Distance/angle</a><a href="#qs-6">6 View</a>
    <a href="#qs-7">7 Tolerances</a><a href="#qs-8">8 Limits</a><a href="#qs-9">9 Special</a>
  </nav>
  ${first ? `<p class="note">This project is empty. You can open this guide again any time from <b>Quickstart</b>.</p>
    <p><label><input type="checkbox" id="qs-nomore" checked> Do not show this automatically again</label></p>` : ''}
  <h3 id="qs-1">1. Overview</h3>
  <p>Eye of Torus measures a scanned polygon model in the browser: surfaces and geometry, features constructed from them, distances and angles, and tolerances. Everything stays on this computer. Nothing is uploaded.</p>
  ${fig('qs-ueberblick.webp', 'Layout: ribbon at the top, tree on the left, 3D view in the centre, properties below')}
  <ol>
    <li><b>Ribbon</b> at the top: import, feature type, distance, view, help.</li>
    <li><b>Tree</b> on the left: data object, features, controls, coordinate systems.</li>
    <li><b>3D view</b>: the mesh. Drag with the left button to orbit, the wheel to zoom, the middle button to pan. The cube and Top, Front and Right follow the active coordinate system.</li>
    <li><b>Properties</b> and the bar below show the selected feature, the point count, and ✓ to create it.</li>
    <li><b>Undo</b> and <b>Redo</b> sit in the title bar (on a phone, at the end of the section row). Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes. The tooltip names the action, for example “Undo: Delete Plane 3”. A new action after undo clears the redo list. Opening a project or starting a new one clears the history. While a text field is focused, Ctrl+Z edits that field.</li>
  </ol>
  <h3 id="qs-2">2. Import a data object</h3>
  ${fig('qs-import.webp', 'Load a sample part or import your own STL file')}
  <ol>
    <li><b>Home › Import</b> opens an STL, PLY, or OBJ file (gzip is fine). The unit (mm, cm, m, inch) is suggested from the size.</li>
    <li><b>Home › Load sample</b> loads an example: Form deviation demo (the one that opens first) or the Multi-Feature plate. The regular web version also has a CAD surface model. The offline test file does not include that CAD sample, because CAD import is temporarily unavailable there.</li>
    <li>The mesh appears as the data object in the tree. <b>Home › Save project</b> writes .mw3d (the mesh, features, and controls). Autosave keeps the last project in this browser.</li>
  </ol>
  <h3 id="qs-3">3. Create features</h3>
  ${fig('qs-merkmal.webp', 'A plane from one click; the points used in the fit are coloured')}
  <ol>
    <li><b>Start › Features</b>. <b>Smart Detect</b> (Auto) grows a region from the pick circle and names the type. A click in the middle of a face stays a surface (plane, cylinder, cone, sphere, torus). A click that covers both a wall and the neighbouring face can be a circle, slot, or line.</li>
    <li>Right after the click, the panel and a blue <b>Recognised:</b> label show the type (Plane, Circle, …). Another click updates that label. Add region adds a further face. Aux-plane points plus wall points become a circle, slot, or line in the plane you selected, whichever click came first. The normal points to the same side as that plane.</li>
    <li><b>Brush</b> paints exactly the points to use, with no growing. Switching from Smart Detect to Brush keeps the auxiliary plane, so further points stay in that plane.</li>
    <li>Orange points are the fit; blue points are the auxiliary plane. The bar shows point count, form, and standard deviation. <b>✓</b> creates the feature.</li>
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
    <li><b>Start › Distance</b> or <b>Angle</b>. Two features already selected in the tree fill both slots. Clicking another feature replaces the current slot. Those features are highlighted in the 3D view.</li>
    <li>The dimension plane starts as the principal plane of the active coordinate system that faces you (XY, XZ or YZ). The value is the 3D length or the X, Y or Z component in that system.</li>
    <li>Drag the number along the dimension line, including past the witness lines. The anchor point on the line moves on its own: the number does not follow it, and moving the number does not move the anchor. The dimension line extends to an anchor that sits past a witness. While the value is between the witnesses the arrows point outward. When the value sits outside them, the arrows point inward, on either side.</li>
    <li><b>Click to create · drag to move label/anchor · Enter.</b> A click that does not move creates the feature, including when the hand cursor is over the number or the anchor. A drag only moves that handle. Enter does the same as the click. The number and the anchor slide along the arc. Past either leg the arc itself continues, so the value stays on the circle. Acute, 180−x, 360−x and 360−(180−x) each have their own check feature, and that choice is saved with the project. <b>✓</b> creates it as well.</li>
  </ol>
  <h3 id="qs-6">6. View settings</h3>
  ${fig('qs-ansicht.webp', 'View menu with Hide back faces')}
  <ol>
    <li>The <b>cube</b> and <b>View</b> in the ribbon set iso, top, front, and the other directions. ⌖ centres the selection.</li>
    <li><b>⚙</b> on the view: transparency of the data object and of the CAD model, geometries, annotations, and mesh edges.</li>
    <li><b>Hide back faces</b> does not draw triangles whose back side faces the camera. A room scanned from the inside can be seen from outside. Off by default. The scan only. It is not saved into the measurement. Section tools are not in this menu.</li>
    <li>With back faces hidden, a click hits the surface that is actually visible.</li>
    <li><b>Coordinate systems.</b> Start › New 3-2-1 builds a system from three features (primary, secondary, tertiary). Each slot can be any feature. <b>Constrains</b> says what that datum locks: a circle can be <b>Origin only (center)</b> or <b>Direction + origin</b> (the plane normal is Z and the origin is the center). A later circle can aim an axis at its center, in the plane perpendicular to an axis already set. A plane locks a direction, and can also pin the origin along its normal. A line or a cylinder axis locks a direction, and can pin the origin onto the axis. A point locks the origin only. A choice that cannot work (a point as a direction, a direction already locked, a parallel secondary, a center that lies on an axis already set) is disabled and the reason is shown. The dialog lists the six degrees of freedom, three translations and three rotations, as locked or open. <b>Fully constrained</b> appears only when all six are really locked. The X, Y and Z boxes are offsets in millimetres along those axes, not the point an axis points toward. Creating a system that is still open warns and names what is missing. It only changes how X/Y/Z are reported: values, controls, the view cube and Top/Front/Right. The mesh does not move. Rotate 90° about the primary axis swaps the other two axes, with a sign change. Activate makes it current. Global (WCS) in the tree restores the world numbers. Right-click the system, or double-click it, and choose Edit to change the features afterwards. A system saved before this choice keeps its previous origin.</li>
  </ol>
  <h3 id="qs-7">7. Tolerances</h3>
  ${fig('qs-toleranz.webp', 'A control with nominal, tolerances, and IO or NIO status')}
  <ol>
    <li>Select a feature in the tree. In the dialog add a control, for example form, diameter, or distance.</li>
    <li><b>Nominal</b> is the target value. <b>Tol+</b> and <b>Tol−</b> are the deviations. Form uses a zone from 0 to t.</li>
    <li>The status is <b>IO</b> (inside) or <b>NIO</b> (outside), coloured in the table and on the feature. A form control uses a zone from 0 to t. Other controls use nominal ± tolerances.</li>
    <li>Options can turn on general tolerances from ISO 2768 / ISO 286. Otherwise the values are typed by hand. A position or other datum control can ask for theoretically exact dimensions: type them from the drawing. No CAD model is required.</li>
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
  <p class="note">These steps were measured in desktop Chrome on a typical machine. They are estimates, not a guarantee for every device. CAD reference surfaces (STEP/IGES) are not described in this guide.</p>
  <h3 id="qs-9">9. Special features</h3>
  <p>These are in the app and are not the usual PolyWorks Inspector set. Each one is what the current version actually does.</p>
  <h4>Torus</h4>
  <p>Start › Features › More › <b>Torus</b>. Click the tube surface, or paint it with the brush. The fit is a torus: centre, axis, centre-circle diameter, and tube diameter. ✓ creates it like any other feature. Smart Detect can also name a torus when the click is on that surface.</p>
  <h4>Reduce the triangle count</h4>
  <p>Start › Mesh editing › <b>Reduce</b>. Quadric edge collapse removes triangles while the new surface stays within the tolerance of the original, both ways, and normals stay close. Flat areas shrink more than edges and radii. Run it from the dialog. Compare colours the result against the original. Restore original puts the mesh back. Reduction does not change features you already created until you refit them.</p>
  <h4>Edit a coordinate system later</h4>
  <p>A system you built with New 3-2-1 stays in the tree. Right-click it, or double-click it, and choose <b>Edit</b>. Change the primary, secondary, or tertiary feature, or rotate the frame by 90°. Activate still chooses which system reports X/Y/Z. The mesh itself is not moved.</p>
  <h4>Fit a surface to the points you selected</h4>
  <p><b>Brush</b> paints the points and does not grow a region. The feature type in the panel (plane, cylinder, cone, sphere, torus, or freeform) is fitted to exactly those points. Changing the type refits the same points. Freeform fits a B-spline surface. ✓ creates the feature from that fit.</p>
  <h4>Datum tolerances without a CAD nominal</h4>
  <p>A control such as position can use a datum and theoretically exact dimensions while the feature itself was measured from the scan. Add the control, pick the datum letters, and type the nominal coordinates from the drawing into the TED fields. The measured geometry is compared with those numbers. You can confirm a value suggested from the actual part, but only when it matches the drawing. A CAD model is not required for this.</p>`;
}
