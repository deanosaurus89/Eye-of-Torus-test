import { bindEscClose, bindSwipeClose } from './ui/overlay';
// Version (git revision + build date, injected by Vite) and the "What's new" dialog shown once after each deploy.
import { t } from './i18n';
declare const __BUILD__: { version: string; rev: string; date: string } | undefined;
export const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : { version: 'dev', rev: 'dev', date: new Date().toISOString().slice(0, 10) };
/** Semantic version YEAR.MAJOR.DEPLOY (package.json). */
export const versionText = () => `${t('Version')} ${BUILD.version} · ${BUILD.date}`;
/** Newest first. Keep entries short; shown after a deploy and under Help › What's new. */
export const CHANGELOG: { version: string; date: string; items: string[] }[] = [
  { version: '2026.0.91d', date: '2026-12-10', items: [
    'The first best fit after a CAD model is loaded is much faster. The CAD target is built in one pass and sent to the calculation thread once.',
  ] },
  { version: '2026.0.91c', date: '2026-12-10', items: [
    'Smart Detect builds its edge index once per CAD model, off the page thread, and a click only searches the edges next to the pointer. A face with thousands of edges is sent in small pieces, so the page does not freeze. The progress bar stays indeterminate until the search has finished, and Cancel stops it.',
    'Best fit uses the scan in its current alignment and does not apply that alignment a second time, so the residual stays as good as the pre-alignment. The CAD target is built in the calculation thread. Progress moves forward from the start.',
  ] },
  { version: '2026.0.91b', date: '2026-12-10', items: [
    'Smart Detect on a large CAD model only looks at faces next to the one you picked. A slot is found from edges that meet, and the progress bar stays up, with Cancel, until that search has finished.',
    'Best fit’s 10 % is a tenth of the scan points, taken in an even stride. The fit runs off the page thread, and the progress bar starts at once and only moves forward.',
  ] },
  { version: '2026.0.91', date: '2026-12-10', items: [
    'Smart Detect on a large CAD model no longer freezes the page. Face samples are built once, with a progress bar and Cancel, and a click only looks at faces near the pointer.',
    'Best fit starts from the current alignment. A full scan of about 6 million points finishes in under 20 seconds, and 10 % of the points in a few seconds, with progress and Cancel.',
    'A circle, slot, line or polyline keeps the auxiliary plane you selected, including after a refit, a reload, and a brush selection on the mesh.',
  ] },
  { version: '2026.0.90', date: '2026-12-08', items: [
    'A nominal created from a CAD face is that whole face. Wires follow each edge’s direction in the face, so a reversed edge is no longer sampled backwards. A hole is the smaller loop inside the largest one, including a thin ring, even when the kernel’s outer wire is the hole. Trimmed follows the CAD face in its own parameter domain, split at the seam, for a plane, cylinder, cone, sphere or torus. A partial wall stays partial. Untrimmed is the full analytic surface. Two CAD faces that are halves of one cylinder become one cylinder.',
    'Add region still joins a face the automatic match missed.',
    'A circle, slot or line highlight is a thin stroke a couple of pixels wide, so neighbouring curves stay separate. The CAD model is one colour. Curves and edges are a second colour, still switched with View › Curves/edges.',
  ] },
  { version: '2026.0.89', date: '2026-12-08', items: [
    'CAD import joins faces that lie on the same surface and drops the split edge between them. Spline concatenation is off, because it aborted the whole join on some files. If that pass throws, the error is shown in the status line and the join is retried. Unify edges and unify faces stay on, and internal edges are not kept.',
    'A nominal plane is trimmed to the CAD outer contour and its holes. Margin moves that boundary inward. Max distance is only the band normal to the plane, so it does not grow past an edge or close a hole.',
    'Import logs read, transfer, join, tessellation, post-process, edge build and render. The OpenCascade startup is separate. View › Coordinate cursor shows X Y Z under the pointer, in the active coordinate system, with an optional normal and the CAD face id. Alignment has its own ribbon tab. Best fit can use 100 % of the scan points, or 50 %, 25 %, 10 % or 1 %, one point per voxel. The result shows how many points were used.',
  ] },
  { version: '2026.0.88', date: '2026-12-07', items: [
    'A feature is extracted in the alignment that is active at that moment, and that alignment is stored on the feature. Used points, the fitted geometry and deviation whiskers stay on the scan after the alignment moves.',
    'The fit and the form use every accepted point. A short sample is only a start value. Search keeps every point within the max distance of the trimmed nominal; a circle is the 3D distance to the curve. Angle (default 20°), sigma (default 3 robust standard deviations) and that max distance then run against the current fit, starting from the nominal, and the survivors are refitted until the set is stable. If a filter leaves too few points, the counts show that short set and the dialog warns you. The unfiltered cloud is not used in its place. The settings are stored with the feature. Cancel stops a best fit before it is stored.',
    'The angle filter removes fillet run-in, run-out and a neighbouring face whose normal does not match the fitted surface, so those points no longer pull the radius. Sigma is a robust deviation from the current fit, starting at the nominal, so a second radius is not absorbed into the fit. A circle that sits slightly off its nominal plane is still found. A plane follows the CAD face mesh, so points outside that face are not kept. A trim or a filter that leaves too few points stays empty: the dialog shows the counts and the previous fit is left as it was.',
    'Clicking a cylinder keeps that cylinder. A neighbouring hole with a different radius is not joined in. CAD edges are separate segments, so a wire no longer draws a chord across the part.',
    'Deviation whiskers scale with the feature size, so a small feature with a large deviation does not throw spikes across the view. A radius that leaves its nominal by more than 0.3 mm or 15 % is reported, including a small pin.',
  ] },
  { version: '2026.0.87', date: '2026-12-06', items: [
    'Large models stay on the full scan. Colour smoothing uses a number grid and is cached per map, alignment and radius, so switching alignment does not smooth the same points again. The first colours are the raw distances; smoothing follows. A long query runs on several workers.',
    'An alignment is a matrix on the scan. The vertex buffer stays as imported, so best fit and auto pre-alignment do not rewrite every point. The progress bar paints before the work starts, and Cancel stops it.',
    'STL welding uses an integer hash. The pick tree for a large scan is built off the main thread. CAD import recognises cylinders and tori in the worker, and the face list is built in small batches so the window can paint.',
    'A circle on a narrow strip keeps points whose normals face the other way when the strict test finds nothing. A fitted radius that leaves the nominal, on a circle or a cylinder, says so. The search band scales with the nominal size so a small pin is not fitted to the wall beside it.',
    'Clicking a cylinder, cone, sphere or torus stops searching neighbouring faces after a short budget, and a dense face does not rebuild its outline from every triangle.',
    'Switching alignment does not trim the CAD again. The trimmed surface is cached until the CAD model or the trim settings change. Autosave stores the colour-map settings only, not the derived distances.',
  ] },
  { version: '2026.0.86', date: '2026-12-04', items: [
    'Reference, Data, Alignments, Color maps, Features and Coordinate Systems share one indent and one eye column. A color map eye shows or hides that map. Nominal and measured sit one level under the feature. Double-click the feature name to open Properties.',
    'Switching alignment keeps the current color map on the scan until the new distances are ready, then swaps. The CAD triangle index stays cached and is not rebuilt from the model.',
    'A circle, slot, line or polyline from CAD starts with Support plane set to Auto. Extract locks that plane to the nominal normal, then takes the feature points. Hole or pin is stored on the nominal and drops points on the wrong side. Band, ring width and minimum points sit next to the distance and the angle, each with a tooltip.',
    'While Properties is open, feature points and support-plane points use two colours in the Coloured points list. Changing an extraction setting previews both. An empty search says so in the dialog and in the list. Closing the list leaves the dialog open.',
  ] },
  { version: '2026.0.85', date: '2026-12-04', items: [
    'Color map distances use one triangle index per CAD mesh and are cached per alignment. Measured on 148,000 points and 298,000 triangles: 109 ms to build the index, 287 ms to query. The previous colours stay on the scan until the new map is ready. The legend is slimmer, draggable, and edited in place. Each color map has its own colour scale.',
    'Controls: no ± buttons on Nominal, Tol+ and Tol−. A typed minus works, including a German keyboard and the numpad. Tol− comes before Tol+. Decimal places follow the global setting. The same tick and tolerances apply to every selected feature of one type.',
    'Double-click a feature to open its properties. Name, how it was created, display, datum, then one Extraction section with one Extract button. Support-plane points can be shown from the menu, and a parameter change previews the new points before Extract.',
  ] },
  { version: '2026.0.84', date: '2026-12-04', items: [
    'Color map measures every scan vertex, then smooths that distance with a Gaussian neighbourhood. The old average painted one colour on each grid cell, which is what made the hard-edged blocks.',
    'The scale uses the same smoothed values as the colours. A curve sits on the histogram, and each bar shows its percentage. Min and Max recolour at once. Tolerance band ± is the green band. Points outside Min and Max take a chosen colour, or they are hidden. The scale can fold down to a tab.',
    'Color map and Alignment (Beta) are their own groups on the Start ribbon. A click in the tree only selects an alignment; Activate is on the right-click menu. Each alignment type has its own icon.',
  ] },
  { version: '2026.0.83', date: '2026-12-04', items: [
    'The tree order is Reference, Data, Alignments, Color maps, Features, then Coordinate Systems. Alignments and color maps use a right-click menu (Activate, Deactivate, Delete, Properties). A color map is recomputed when the active alignment changes.',
    'Color map lives on the Start ribbon, with neighbourhood average as the default display and a radius you can also set in Home › Options. The scale sits at the top of the view. Min and Max appear when you click it. Out-of-range values have their own end boxes.',
    'Curve features have one Extract action. The support plane is always searched around the nominal, and the points are projected onto it before the fit.',
  ] },
  { version: '2026.0.82', date: '2026-12-03', items: [
    'Right-click a multi-selection in the tree to extract measured geometry for every selected nominal. One undo step, with a count of done, failed and skipped.',
    'Home has Color map. It compares the aligned scan to the CAD model and says so when the scan or the CAD model is missing.',
    'Extracting a circle, slot, line or polyline can use Auto, Ring, or an existing plane as the support plane. Re-extract applies the current settings, and the used scan points stay visible.',
    'Full cylinder and full cone join unsewn NURBS halves by fitting both faces together, so a tilted half no longer drops its mate. Hover and the created nominal show the whole surface.',
  ] },
  { version: '2026.0.81', date: '2026-12-03', items: [
    'Alignment is a decision tree: Scan to CAD (pre-align, then best fit) or Geometry to Geometry. N-point Solve returns to the one 3D view; Edit pairs reopens the split. Switching an alignment refreshes every control and label.',
    'Right-click a nominal, or Features, to extract the measured feature from the aligned scan. Max distance, max angle and margin stay on the feature. One undo step.',
    'Scan to CAD is a color map in the tree: signed distance, blue / green / red, and a scale you can change without recomputing.',
    'Auto and Cylinder, Cone or Sphere join every adjacent unsewn half on hover and on the created nominal, including a NURBS half whose own fit is a few tenths of a millimetre off.',
  ] },
  { version: '2026.0.80.1', date: '2026-12-03', items: [
    'Full circle and full cylinder (cone, sphere) are the defaults. Arc is the other choice for a circle. Adjacent unsewn halves join on the first click, including a flipped axis.',
    'A circle, arc, line, slot or polyline is drawn thick only while you hover or preview it. After Create it is a normal line.',
    'Auto and Slot mode follow a slot across faces. Pick on model for a slot is 3 points on the first end arc, then 2 on the opposite arc.',
    'Alignment split view shows one scan mesh and a center divider. A pair can start on CAD or on the scan. N-point uses the original scan coordinates, so Solve does not apply an alignment twice. Auto tries axis flips and swaps, then a short best fit, and keeps the closest.',
  ] },
  { version: '2026.0.80', date: '2026-12-03', items: [
    'A NURBS face is recognised as a plane, cylinder, cone, sphere or torus when its points lie on one. Smart Detect then joins every adjacent face of that surface, including unsewn halves and a flipped axis.',
    'Circles, arcs, lines, slots and polylines are drawn as a thick stroke on top of the CAD face. A partial circular edge stays an arc; Full circle closes it. Auto proposes a slot when the contour is two lines and two semicircles.',
    'Alignment (Beta) is one dialog: N-point in two independent views, Auto pre-alignment, then best fit. Solve reports the RMS and moves the scan. Original and undo put it back.',
  ] },
  { version: '2026.0.79', date: '2026-12-02', items: [
    'Pick on model is hidden in Auto and for Freeform. Slot and Polyline have it: a slot is two points on each straight side plus one point on each end, a polyline is vertices in order and Create finishes it. The Create row wraps so Region stays clickable.',
    'Smart Detect on a cylinder, cone, sphere or torus includes every CAD face of the same surface. In Auto, a curve or edge near the pointer wins over the face. View can draw the CAD triangle mesh; it is off by default.',
    'Alignment (Beta) stores a transform of the mesh. Measured features move with it. N-point, best-fit, 3-2-1 and feature fit. Original is always one click away, and activating or deleting is one undo step.',
  ] },
  { version: '2026.0.78.1', date: '2026-12-01', items: [
    'Create shows Pick on model next to Smart Detect, for Nominal (CAD edges, curves and vertices) and for Measured (mesh vertices), with a hover snap and a live count. Cylinder and cone are 3 points on the circle plus one point for the length.',
    'CAD display meshes use a tight chord and about 8° angular deflection, with surface normals and smooth edge curves, so fillets and bores are no longer jagged.',
  ] },
  { version: '2026.0.78', date: '2026-12-01', items: [
    'STEP and IGES import stays in the web version. A nominal from a clicked CAD face uses the analytic B-Rep (plane, cylinder, cone, sphere, torus, circle) and is trimmed to the face boundary. Creating it is one undo step. New project clears the CAD model.',
    'From points: pick a feature type and click the mesh. Each click snaps to the nearest vertex. Plane 3, circle 3, sphere 4, cylinder 5, cone 6. Extra clicks refine the fit. Creating the feature is one undo step.',
  ] },
  { version: '2026.0.77.2', date: '2026-11-26', items: [
    'Undo and Redo each take one step. Restoring a step keeps the measured geometry of the steps before it. Loading a sample is not an undo step.',
  ] },
  { version: '2026.0.77.1', date: '2026-11-26', items: [
    'Load sample keeps only the Form deviation demo. The large test meshes are not stored in git; a check that needs one skips when the file is absent. Help › Test checklist stays.',
  ] },
  { version: '2026.0.77', date: '2026-11-25', items: [
    'Undo and Redo in the title bar cover features, check features, coordinate systems, annotation moves and mesh edits. Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z (Cmd on macOS). The tooltip names the action. A text field keeps its own undo while it is focused.',
  ] },
  { version: '2026.0.76.1', date: '2026-11-25', items: [
    'Load sample again shows the form deviation demo, the Multi-Feature plate and the CAD model. Flansch, Island demo and the Training part stay in the repository for tests. Help › Test checklist stays.',
  ] },
  { version: '2026.0.76', date: '2026-11-25', items: [
    'Load sample again includes Flansch, Island demo and the Training part. The form deviation demo is still the part that opens first. Help › Test checklist is back, and the two test scans are in the repository again.',
  ] },
  { version: '2026.0.75.1', date: '2026-11-24', items: [
    'An angle extension line continues a leg only when the arc lies beyond that leg, and it stops a short way past the arc. Dragging the anchor no longer throws a line out from the anchor.',
  ] },
  { version: '2026.0.75', date: '2026-11-23', items: [
    'Dragging a distance anchor past a witness extends the dimension line to that point. Arrows point outward while the value is between the witnesses, and inward from the outside when the value sits beyond them, on either side.',
    'An angle number and its anchor slide along the arc. Past either leg the arc itself continues, so the value stays on the circle. Acute, 180−x, 360−x and 360−(180−x) all do this, including a small angle. A click that does not drag still creates the feature.',
    'Points added with the brush after recognition are stored on the feature, used in the fit and the form, and kept in the project file. This holds for every feature type.',
    'A circle, slot, line or cylinder keeps its wall points when the auxiliary plane is not found. Choosing an existing plane projects those points onto it, so the position and the height come from that plane.',
  ] },
  { version: '2026.0.74', date: '2026-11-23', items: [
    'The angle number and its anchor each slide along the arc and straight out along either leg. The extension lines grow to meet them. A click that does not drag still creates the feature.',
    'A distance number follows the mouse for 3D, X, Y and Z, including when a user coordinate system is active.',
    '360−(180−x) is its own check feature. The drawing, the value and the ticked control stay together, including after saving and opening the project.',
  ] },
  { version: '2026.0.73.1', date: '2026-11-18', items: [
    'An angle arc follows the number into the opposite wedge of the same type. Extension lines run from the feature to just past the arc and meet it at any radius. Acute, 180−x, 360−x and 360−(180−x) all move the same way, and the anchor stays on the arc.',
    'A circle used after a direction is already set aims that axis at the circle center, in the plane perpendicular to the locked axis. Fully constrained is shown only when the direction is really determined. The X, Y and Z boxes are offsets in millimetres.',
  ] },
  { version: '2026.0.73', date: '2026-11-18', items: [
    'A click on a ready distance or angle creates it, including while the hand cursor is over the number or the anchor. A drag still only moves that handle. Enter creates it as well.',
    'Each datum of a coordinate system says what it constrains. A circle can put the origin on its center, or also use its plane normal as the axis. A point locks the origin only. Choices that cannot work are disabled, and the dialog shows which of the six degrees of freedom are still open.',
  ] },
  { version: '2026.0.72', date: '2026-11-17', items: [
    'The active coordinate system drives X/Y/Z values, controls, the view cube and the standard views. The mesh itself does not move. Switching back to Global restores the numbers.',
    'A distance or an angle opened with two features already selected fills both slots. Another click replaces the current slot, and those features are highlighted in the 3D view. The dimension plane is a principal plane of the active coordinate system.',
    'The dimension number slides along the line on its own. The anchor point moves on its own. Arrows point inward when the span is short or the number sits outside the witnesses.',
  ] },
  { version: '2026.0.71.2', date: '2026-11-17', items: [
    'The Quickstart window scrolls with the wheel, the touchpad, the keyboard, and a finger on a phone, in the web app and in the offline file.',
  ] },
  { version: '2026.0.71.1', date: '2026-11-17', items: [
    'A circle, slot, or line with an auxiliary plane keeps that plane’s height, including when the click or the brush is on the bore wall and when an existing plane is chosen. Brushed points stay the feature points. The status names the step and the calculation can be cancelled. Recognition on the demo part is much faster. The view menu labels Transparency above Data object and CAD model.',
  ] },
  { version: '2026.0.71', date: '2026-11-17', items: [
    'Smart Detect shows the recognised type after the first click and after every further click. A plane plus a wall, in either order, becomes a circle, slot, or line in the plane you selected, with the normal on that side. Switching to Brush keeps that auxiliary plane.',
    'Quickstart has its own icon and opens in a separate window. The guide describes the current tools, including coordinate systems and five special features. The offline test file has no CAD sample.',
    'The product name shown in the app, reports, and guides is Eye of Torus.',
  ] },
  { version: '2026.0.70.1', date: '2026-11-17', items: [
    'The whole interface and the in-app documentation are English. Hide back faces stays in the view menu. Section plane and section box are hidden until that feature is reworked. Quickstart stays on Home and Help, and is no longer in the view menu. The view menu is compact so it fits a desktop screen without scrolling. Internal feature names in project files are unchanged.',
    'npm run build:offline writes a separate single-file test build without OpenCascade. The regular web build still includes it.',
  ] },
  { version: '2026.0.70', date: '2026-11-17', items: [
    'Quickstart. A short guide (Start and Help › Quickstart, also in the ⚙ menu) with screenshots: import, features, constructions, distance and angle, the view including back faces and the section, tolerances, and measured size limits. An empty project can offer it once; it can be closed and opened again. The app still runs only in the browser.',
  ] },
  { version: '2026.0.69', date: '2026-11-17', items: [
    'Interior view of an enclosing scan. The view menu (and Options › Display) has Hide back faces: back faces of the scan are not drawn, so a room can be seen from outside. Section plane and Section box cut the scan and the CAD model from any side. Picking lands on the surface that is still visible. Fits and check features are unchanged; the section is not saved into the measurement.',
  ] },
  { version: '2026.0.68.1', date: '2026-11-13', items: [
    'A construction or derived-feature error from a project file is escaped before it is written into the feature tree, so it cannot break out of the title attribute.',
  ] },
  { version: '2026.0.68', date: '2026-11-13', items: [
    'OpenCascade ships with the app again. Glue and wasm load from this origin only, and only on the first CAD import, trim, retess or export. The app does not contact a CDN. If the local files fail to load, the app says so.',
  ] },
  { version: '2026.0.67', date: '2026-11-13', items: [
    'OpenCascade (glue and wasm, 2.0.0-beta.b5ff984) is downloaded from a pinned CDN only when a CAD file is imported, trimmed, retessellated or exported. It is not in the build. If the download fails, the app says so.',
    'The geometry and mesh-edit workers no longer carry a second and third copy of three.js. The main bundle is split into three.js, the BVH, and the app. The tester checklist is no longer part of the shipped app.',
  ] },
  { version: '2026.0.66', date: '2026-11-13', items: [
    'Load sample keeps three parts: Form deviation demo, Multi-Feature plate, and the CAD surface model. The training block, shaft/flange and islands demo are no longer included.',
  ] },
  { version: '2026.0.65', date: '2026-11-13', items: [
    'No change to measurement. The two large test scans are no longer in git. The training sample is stored gzipped.',
    'Names and labels that are written into the page are escaped. A stored name cannot carry tags. A check fails if a new name or label is interpolated into HTML without esc().',
    'An uncompressed STL, PLY or OBJ uses the same 512 MB ceiling as a gzip or project zip after unpacking (compressed input is limited to 200 MB). A larger file is refused with a clear message.',
  ] },
  { version: '2026.0.64', date: '2026-11-12', items: [
    'Creating an angle is steadier. The sector has a dead zone on the legs so it does not flicker, and the arc follows the cursor in the view plane with no size cap, including off the part. A click or Enter keeps the sector you see; Esc cancels.',
    'The sector on screen is the angle type in the dialog (acute, 180−x, 360−x) and the one check feature that is created. The dialog buttons follow the preview.',
    'An angle has exactly one ticked check feature, like a distance. Switching it in Control Properties switches the arc and the value. Older projects keep the first ticked angle control.',
    'The dimension label shows that check feature. Switching Distance 3D to Distance Z, or an angle to 180−x, changes the label text as well as the picture. Nothing from creation is left behind.',
    'After you pick a dimension plane, dragging the distance keeps that plane and drops the offset from the previous one. Until you pick one, creation still follows the view.',
  ] },
  { version: '2026.0.63', date: '2026-11-12', items: [
    'Arrowheads meet the witness lines, at the intersection with the dimension line. They no longer sit on the free end of an overhang.',
    'With the number between the witnesses and enough room, the arrows point outward and the line is exactly the witness span. A 3D distance on a tilted plane (tilted circles) no longer keeps a leftover extension.',
    'With the number outside a witness, or the span too short, the arrows point inward and the line runs only to the number on that side, plus one arrow length on the other. An angle arc follows the same rule; the arrowheads stay on the legs.',
  ] },
  { version: '2026.0.62', date: '2026-11-12', items: [
    'The dimension line and the angle arc follow the number exactly. Pulling the number past the witnesses lengthens the line; bringing it back between them shortens the line to the witness span. The same applies to an angle arc and its legs.',
    'The navigation cube snaps to the nearest axis-aligned view of the active coordinate system. A slightly rotated view only turns the small remaining angle, and the up direction keeps the least roll.',
    'A distance has exactly one ticked check feature. Ticking another component unticks the previous one, and the dimension, the tree and the status line switch to that component. Older projects that had several distance controls ticked keep the first one.',
    'The band preview is drawn on the detected side at exactly the offset and the width. Inside a counterbore the ring runs from radius − offset inward by the width; outside it runs outward. Changing offset, width or side redraws it immediately.',
  ] },
  { version: '2026.0.61', date: '2026-11-12', items: [
    'A dimension behaves like a drawing. Dragging the number moves only the picture: off the line or the arc, and past the witness lines or the angle legs. The measured value does not change.',
    'Witness lines are not separate handles. They lengthen only when the dimension line is pulled further out, and they stay attached to the reference points. The drop into the dimension plane stays dashed.',
    'When the number sits outside the witnesses or the legs, or the span is too short, the arrows point inward from outside those lines.',
    'An angle keeps the wedge chosen in the dialog (acute, the opposite angle, or 180−x). Dragging the number or the annotation box no longer flips 79.97° into 100.03°.',
    'Distance X/Y/Z is the same number in the annotation, the dialog, the tree, the status line and the controls: the component in the active coordinate system. The dimension plane is still chosen in the dialog.',
    'A distance or an angle hides when it or a source feature is hidden, and it is deleted with a source feature.',
    'Band / ring for a circle, slot or line uses the side where the face actually is (inside a counterbore, outside a slot). Auto detects that side; Inside and Outside override it. The blue points are only that band, not the whole floor.',
  ] },
  { version: '2026.0.60', date: '2026-11-05', items: [
    'Distance and angle placement is free, like a CAD dimension. Dragging an angle no longer jumps or explodes: the radius follows the pointer and the vertex stays put.',
    'The drag direction picks any of the four wedges. Both legs run through the vertex, so the opposite vertical angle is included, as well as both adjacent 180−x wedges. The arc and the dimension line pull out with no limit.',
    'Witness lines and angle legs stay solid and visible. A line is dashed only where it is the real drop into the dimension plane.',
    'What you grab is what moves. A witness or a leg lengthens. The dimension line or the arc moves, and the line can run past the witnesses. The dot on the line or the arc slides the anchor, and a leader runs from that dot to the annotation box. The box itself can be placed freely.',
    'The number, without a box, stays on the dimension line or the arc. Hiding the annotation leaves that number in place. Small dots mark the points on the features where the dimension is measured.',
  ] },
  { version: '2026.0.59', date: '2026-11-04', items: [
    'Angle: the vertex stays on the intersection of two planes (the point closest to the two centroids), or on the closest intersection or common perpendicular for a plane and an axis or two axes. The arc lies in the plane perpendicular to that line. Orbiting no longer leaves it floating off the edge.',
    'Dragging an angle changes only the radius, and the side when the pointer crosses a leg (acute or 180−x; 360−x with Alt or a double-tap). The vertex and the plane stay put. The radius stays in a sensible range, so the arc no longer jumps or explodes.',
    'Both angle legs are drawn from the vertex outward along the features, past the arc. If a projected direction would vanish, the arc uses the plane perpendicular to the intersection, so a leg is not dropped.',
    'Labels of constructed and derived features no longer show a point count. There is no “0 pts”. A count stays on measured features and on a construction fitted from several points, such as a plane through points.',
    'A new or dragged label shifts just enough that it does not cover another label.',
  ] },
  { version: '2026.0.58', date: '2026-11-04', items: [
    'Distance and angle are placed like a CAD dimension. On creation the dimension plane is the XY, XZ or YZ plane of the active coordinate system that faces the view. It changes only when another plane leads, and the dialog can set it. After confirm it stays on the feature.',
    'The dialog offers 3D and only the two axes in that plane. Everything is drawn in the plane. Witness lines start at the reference point (plane centroid, circle/slot/sphere/point centre, closest axis point) and are dashed on the drop into the plane. Drag the dimension line nearer or further; drag the value along it. The value stays parallel to the screen.',
    'The angle arc lies in the same plane. Drag it out from the corner to read the symbol and the value, and across the corner to switch acute and 180−x. Acute, 180−x and 360−x stay separate controls.',
    'Distance and angle settings are only in the dialog. The bottom action bar is not shown, so it no longer covers the view cube.',
    'Saved dimension views stay in the project file and are no longer shown. Help › Distance and angle explains the calculation.',
  ] },
  { version: '2026.0.57', date: '2026-11-04', items: [
    'Import on iPhone: the file picker no longer hides STL (including a Scaniverse point STL), PLY, OBJ, STEP/STP, IGES/IGS, or XYZ, TXT and CSV point files. The type is read from the name and from the file itself.',
    'Each distance keeps one dimension plane. Coplanar circles, parallel planes, a parallel axis and a plane, and a point and a plane use witness lines. Offset or tilted circles, a tilted axis, and skew axes are a short connector between the closest points, with the value still facing the camera. Orbiting fades an edge-on dimension and dashes the part that the model covers. The lines stay thin, so the part stays visible.',
    'Save view stores the camera and the dimension planes of one distance, or of a set, in the project. Recall opens that picture again. The next report lists the saved views.',
    'While an angle is created, the cursor around the vertex picks the acute angle or 180−x. Alt, or a double-tap on a phone, picks 360−x. Each one stays its own control.',
    'On a phone, a handle on the right edge of the screen opens and closes the dialog. It sits clear of the home-gesture bar.',
  ] },
  { version: '2026.0.56', date: '2026-11-03', items: [
    'Distance and angle dimensions keep a fixed plane: the plane that contains both elements, or the view plane from when the dimension was created. Orbiting no longer moves the lines or the label anchor.',
    'Witness lines drop perpendicular from the measured points onto the dimension line, with a small gap at the point and a small overshoot past the line. X, Y and Z project onto the axis of the active coordinate system.',
    'The value still faces the camera. Dimension lines fade when the view is edge-on to their plane, and the hidden part is dashed.',
    'Drag across the line still sets the height; drag along it still slides the value. Acute, 180−x and 360−x are separate controls: each has its own nominal, tolerance and deviation, and its own row in the list and in CSV and HTML export.',
  ] },
  { version: '2026.0.55', date: '2026-11-02', items: [
    'Refactor: main.ts modularized, AGENTS.md, cleanup (no functional change).',
    'Distance: choose 3D, X, Y or Z while creating. The dimension follows the active view. Drag across the line to set its height; drag along it and the value slides between the arrows.',
    'Angle: switch acute and 180−x, or flip the arc to the opposite side. The value sits on the arc.',
    'Distance and angle annotations use the full feature label: name, decimals, point count and standard deviation when those are on, and the nominal when one is set.',
  ] },
  { version: '2026.0.54', date: '2026-10-29', items: [
    'Islands opens and stays open. A chip selects that island; ✕ dismisses it. Neither click closes the list.',
    'A measured point is placed with a click or the brush. Smart Detect does not grow a plane or a cylinder under it. A nominal point is the spot under the cursor, with the face normal. The face is not highlighted.',
    'A nominal plane is trimmed to the CAD wires of the face. An untrimmed surface rectangle is dropped on its own; the real outline and the islands stay. Several coplanar regions are one plane.',
    'A half cylinder, cone or sphere stays a half until Add region brings the other half. The two regions become one analytic feature. When they close the wall, the feature is the full surface.',
    'Circle, slot, line and polyline on a nominal look at edges only. The face under the cursor is not selected and is not highlighted. An auxiliary plane does not drive that pick. A nominal circle follows the CAD arc, not the full circle, so a later extraction stays in that sector.',
  ] },
  { version: '2026.0.53', date: '2026-10-29', items: [
    'The create dialog is a bit rounder: cards for Nominal or Measured, Create or Construct, and the tools, on the desktop dialog and on the phone sheet. Previous layout is unchanged.',
    'After the green check the Feature Builder stays open. The pick and the preview reset so the next feature can be created; Nominal or Measured and Create or Construct stay until you cancel.',
    'A circle, slot or line taken as Nominal from CAD does not show an auxiliary plane. The auxiliary plane stays under Measured.',
    'An explicit Plane highlights and creates only on faces that are planes. A sphere or a cylinder under the cursor does not light up and does not become a plane. The same lock applies to Cylinder, Cone, Sphere and Torus. Smart Detect still classifies the face.',
    'A CAD plane is trimmed to the face boundary. A wire that was the untrimmed surface rectangle (much larger than the face) is no longer used as the outline. Cylinder, cone, sphere and torus follow the same wires.',
    'Reference CAD can be fully opaque. Turning transparency off ignores the slider, the same way as the data object. While it is on, the model fades instead of staying ghosted at every slider position.',
    'Construction: the axis of a cylinder or a cone cut by a plane is a point directly. The axis is taken from the feature. Nominal and Measured both keep the dependency.',
    'New features start with every control off. Position, midpoint, diameter and the other characteristics are ticked only when you opt in.',
  ] },
  { version: '2026.0.52', date: '2026-10-29', items: [
    'Create starts in the dialog: Nominal or Measured (the choice stays, and a side is offered only when that data exists), then Create or Construct. Create is the Feature Builder. Construct is the construction panel (From / To and ✓) in the same place, without the brush or Smart Detect. After ✓ the dialog shows how the feature was made. A construction remembers its parents; change them in the properties and the dependency stays.',
    'A feature can be nominal only, measured only, or both. The tree lists Nominal, then Measured. The auxiliary plane of a circle, slot or line sits under Measured.',
    'A CAD surface (plane, cylinder, cone, sphere, torus) is trimmed to the real face wires — the outer loop and the islands — on the analytic surface. The preview and the feature follow those model curves. The old fill kept whole grid cells, so the edge stepped off the CAD boundary.',
    'Previous layout, in the panel or under Home → Options, still restores the bottom Feature Builder on a desktop and on a phone. The choice is remembered.',
  ] },
  { version: '2026.0.51', date: '2026-10-29', items: [
    'Feature Builder opens in the right-hand dialog while a feature is being created (a side sheet on a phone, so the view cube and the view controls stay put). When you confirm or leave, the dialog shows the object properties again. Previous layout, in the panel or under Home → Options, restores the bottom Feature Builder on desktop and on a phone. The choice is remembered.',
    'The dialog builder keeps Nominal | Measured at the top, a thin stat line (type icon, flatness, standard deviation), Smart Detect, Add region, Brush and Region back. After Smart Detect, Add region is the next mode. Islands stay collapsed to a count until you open them. Brush radius sits under Advanced. Boundary exclusion is offered for Nominal only.',
    'Orbit can tumble several full turns about the horizontal screen axis. Changing the type before ✓ refits the same points. A nominal pick uses the normal mouse cursor; the radius ring stays on Measured.',
    'Home → Import also takes IGES and STEP and adds them as a Reference. The display mesh is coarser and can be remeshed from the tolerance in the CAD dialog without reading the file again. Create and fits still use the analytic face (or a NURBS sample of the surface), and the drawn patch is trimmed to the face boundary.',
    'Nominal features fill the nominal column of their controls from the CAD fit (diameter, plane coordinates, cylinder axis, and so on). A construction from nominal geometry keeps a Soll component; a measured construction keeps Ist. A nominal you type by hand is marked and can be reset to the value from the Soll geometry.',
  ] },
  { version: '2026.0.50', date: '2026-10-29', items: [
    'Feature Builder is tighter: Nominal or Measured on the first row, with Datum / Reference beside it. Smart Detect, Add region (offered as soon as a face is recognised), Brush and Region back sit on the next row. Islands are small chips with ✕. Advanced is one chevron. Options, or Previous layout in the panel, restores the previous Feature Builder. The choice is remembered.',
    'The tree is flat: Data, Reference, Features and Coordinate Systems are the same level. There is no Objects folder. Each group has an eye that shows or hides everything inside it. Pin stays on Data and Reference.',
    'CAD plane, cylinder, cone, sphere and torus — including IGES faces stored as splines — highlight as a solid surface and ✓ creates Nominal or Measured, in Auto and as an explicit type. A Point can be picked anywhere on the CAD model. Auto does not offer Freeform; that type is only the Freeform button. Nominal keeps a pointer and no brush. Measured keeps the brush and the radius.',
  ] },
  { version: '2026.0.49', date: '2026-10-29', items: [
    'Mobile CAD nominal: a tap on an edge or curve (circle, slot, line, polyline) highlights it, shows the preview and ✓ / Create nominal, then adds a Nominal in the tree. The same confirm step works for surfaces. Auto (Smart Detect) and an explicit type both confirm. A fingertip of slack reaches the edge; the middle of a face stays a surface. A real drag still orbits. Nominal or Measured stays the choice you made.',
    'Straight and circular CAD edges stored as splines (typical of IGES) are recognised as a line or a circle, so a curve tap is no longer only a lit face with no Create button. If the ray lands on the neighbouring face, the edge still wins.',
    'Circle, slot and line create menus match. Polyline uses that menu: From CAD creates the nominal (tangent segments until a corner). The old “comes later” entry is gone. On a scan, derive the polyline in Analyze as before.',
  ] },
  { version: '2026.0.48', date: '2026-10-28', items: [
    'Mobile CAD nominal: a finger tap on the CAD model highlights the recognised face or edge and opens ✓ / Create nominal, the same confirm step as a measured feature. The tap is read where the finger went down, including a small movement that used to be swallowed as orbit — the view returns to that moment so the face under the finger is the one that was hit. A real drag still orbits, and a second finger still pans and zooms. Nominal and Measured stay an explicit choice; there is no Auto. A face is still a surface feature and an edge is still a circle, slot or line.',
    'View › Annotations: Maximize spreads labels so more of them fit on screen. Grid snaps them to a screen raster. A label you have dragged stays at that position (🔒) and is not moved by either layout. Reset positions still clears the pin.',
  ] },
  { version: '2026.0.47', date: '2026-10-28', items: [
    'CAD import builds one display mesh for the whole model (chordal error at most 0.75 mm; previously each face at diagonal/1500, and an exact area on every face). On the included CAD sample the tessellation step goes from about 13 s to about 3.4 s. Picking and CAD nominals still use the analytic face. Reading the IGES/STEP file is unchanged (about 14 s on that sample).',
    'Plane on one wall of a slot stays on that wall. Choosing Plane no longer walks the round ends onto the opposite wall and fits a plane between them. Smart Detect in the middle of the wall is unchanged.',
    'Construction: a line from the straight section of a plane with a cylinder (plane parallel to the axis), a cone (plane through the apex) or a freeform surface when that section is straight. A torus section is a curve; the construction says so. The torus axis is unchanged.',
    'Nominal or Measured is an explicit choice and stays for the next feature. There is no Auto. Measured keeps click-and-grow and the brush. A CAD nominal is the pointer only: a face hit is the surface (including freeform), an edge hit is a circle, slot or line. Create nominal adds it to the tree. Polyline is only the Polyline type: tangent CAD line segments are joined until a corner.',
  ] },
  { version: '2026.0.46', date: '2026-10-28', items: [
    'Feature Builder, the tree and dialogs label the two components measured and nominal.',
    'Smart Detect shows the recognised type again (plane, circle, cylinder, cone, sphere, torus, freeform, slot, line), including on hover before the click.',
    'Boundary from Geometry for cone, cylinder, sphere and torus draws the fitted surface. Cone uses the full mesh frustum. Cylinder uses a full turn over the height of the points when the wall is closed, and an arc when the wall is open. Points still draws the clicked triangles. Dismissed islands still close openings in the point boundary.',
    'Every tree object can be deleted from the right-click menu, including the data object and reference objects. Center, Properties and transparency are on data, reference and features.',
    'CAD nominal: recognition can be confirmed with Create nominal (and ✓). The feature is added to the tree with its orientation stored. Fit criterion and the normal angle are not on this path; brush radius stays. Surface and curve features both confirm. Intersecting two nominal planes creates a nominal line that depends on them.',
  ] },
  { version: '2026.0.45', date: '2026-10-28', items: [
    'New project clears the whole scene: features, annotations, CAD reference, data object and overlays. A label left on screen after New project (seen on iOS) is removed with the rest.',
    'CAD opacity is separate from the data object and starts opaque. The gear above the view cube has a Data object control and a CAD control; the same split is in the View ribbon, the CAD context menu and the dialog (Options, polygon model, CAD).',
    'CAD nominal: a click highlights the recognised geometry, then ✓ creates it. Auto follows the hit (CAD → Soll, polygon → Ist); Advanced can still force one side. Forcing Soll no longer falls through to a scan fit. Freeform is not an Auto result — only an explicit Freeform type. The CAD-Soll panel has no brush radius, fit criterion or other scan parameters.',
    'Tree groups: Data, Reference, Features (coordinate systems, curves and reports stay). CAD faces sit under the reference object and start collapsed.',
    'Surface boundary on a scan is the triangle edges of the selection, slightly darker than the fill. The smoothed outline is gone. Cylinder, cone, sphere and torus: Boundary from Geometry | Points is active again and shown in the create dialog. Geometry is the analytic fit (full wall or frustum); Points is the clicked selection. Dismissing an island closes that opening in the geometry. Boundary exclusion distance and boundary smoothing stay greyed out on a scan.',
  ] },
  { version: '2026.0.44', date: '2026-10-28', items: [
    'Plane: dismissing an island (✕) or treating a hole as closed fills that opening in the frozen boundary and in the plane surface used for a later extract. The fit points stay outside the bore. A real island that was not dismissed still leaves a hole.',
    'Cone: display and extract-from-geometry use the fitted cone over the frustum the mesh covers (full turn when the wall is closed), not only the click-grown patch. Open ends stay at the mesh/CAD limit — the apex is not added past the scan. If that refit runs onto a blend, the point set stays the grown patch and the drawn cone is still the full frustum.',
    'Sphere: the feature is drawn as the complete sphere, and extract-from-geometry already searches the whole spherical shell. The same blend guard as before keeps a bad refit off the point set.',
    'Cylinder is unchanged: fitted geometry is still the full turn over the height of the points (2026.0.27). Boundary, exclusion distance and smoothing stay greyed out on a scan.',
    'Includes the 2026.0.43 CAD nominal prototype (Soll from a CAD face, extract actual from nominal) on the same version.',
  ] },
  { version: '2026.0.43', date: '2026-10-28', items: [
    'Prototype: nominal (Soll) features from the CAD model in the same Feature Builder as the polygon. Auto uses the pointer target — CAD face → Soll, polygon → Ist. Advanced › Nominal / actual can force Soll, Ist or Auto.',
    'A click on a CAD face previews the analytic geometry (plane, circle at a circular edge, cylinder, cone, sphere, torus, slot contour, freeform surface) labelled Soll. ✓ creates the feature with a Soll component (method From CAD). The tree shows Soll under the feature; Ist appears only after an actual exists.',
    'Extract actual from nominal: with a scan in the same coordinate system, the feature dialog collects mesh points near the Soll geometry and fits them (same search as re-extract, seeded by the nominal). Alignment itself is not changed.',
    'Boundary, boundary exclusion distance and boundary smoothing stay greyed out for a scan. They still apply only to a CAD nominal.',
  ] },
  { version: '2026.0.42', date: '2026-10-28', items: [
    'Coloured points are mesh vertices: used points, auxiliary-plane points, the creation preview, the brush and the re-extract preview are drawn as dots, not as coloured triangles. The brush selects vertices.',
    'A legend at the top left of the 3D view names those colours. ✕ on the legend leaves that view.',
    'Islands: Exclude is part of Islands. ✕ removes a bore and its blue contour; the chip stays struck through and can be restored. Click shows the island. Island (hole, countersink, bump) is not the same as a region (Add region). Right-click finishes Add island area.',
    'Re-extract with Boundary from points stays inside the creation point set. Repeating it does not collect more points. Boundary from fitted geometry is unchanged.',
    'Trim zone (Remove inside / Keep inside) is removed from re-extract.',
    'Boundary, boundary exclusion distance and boundary smoothing are greyed out for a scan. They apply only to a CAD nominal, later. Islands, search distance and the normal angle stay.',
    'Circle and slot: the auxiliary plane is the face at the wall end nearest the click, and the inner or outer contour nearest the cursor wins. Add region does not jump onto the other contour.',
    'Cylinder and cone recognition follows form error along the same surface, and a clear taper is kept as a cone.',
    'Training part (beispielteil) is listed in Load sample part.',
    'Test page: marking ✅ archives the item. Archived items stay hidden until “Archivierte anzeigen”. The active list is the open items from 2026.0.41 plus the checks for this release.',
  ] },
  { version: '2026.0.41', date: '2026-10-26', items: [
    'Feature Builder (3D view context window): before the first click only ✨ Smart Detect and ⚙. After detection: Add region (strictly additive), Brush add, Exclude. Smart Remove region is gone – paint exclusion and island chips cover it.',
    'Boundary [Geometry | Points] only for cylinder, cone, sphere and torus. Hidden for planes and for circle, slot and line.',
    'Island chips: ✕ excludes a bore, countersink or bump; the chip stays and can be restored until ✓.',
    'Smart Detect returns a circle, slot or line only when the pick covers both the wall and the adjacent face. A click in the middle of a face stays a surface feature.',
    'Auxiliary plane of a circle, slot or line is the face at the wall end nearest the click (inner or outer edge).',
    'New project, and Load data / Load sample: one data object. If data exists, confirm “Load and create a new project”. Unsaved changes are asked first.',
    'Transparency is one setting for the gear above the cube, the Analyze context window and Home › Options. Hiding the mesh in the tree hides a transparent model completely.',
    'Show aux-plane points of an assigned plane shows that plane’s own points.',
    'iPhone: the view gear and the navigation cube stay above the 3D view context window, and move up with it when the panel grows.',
  ] },
  { version: '2026.0.40', date: '2026-10-20', items: [
    'Feature Builder (new creation panel): one main action “✨ Smart Detect” – tap a face and the feature is detected (or fitted as the chosen type). Type, pick radius and the Brush path are under “Advanced parameters”. The Auto icon is no longer pre-highlighted.',
    'After detection: “＋ Add region” adds a further region and keeps the original, “🖌＋ Brush add” paints further points onto the same feature (selection and type stay), “− Remove region” as before.',
    'Auxiliary-plane options (Auto / ring / plane) now also appear when Smart Detect found a circle, slot or line.',
    'Boundary from: the default is now the fitted geometry.',
    'Slot whose wall is not square to the face (e.g. milled vertically into an inclined face, Multi-Feature plate top left): a click on wall, arc or corner gives the whole slot; small gaps in the wall are bridged only if the fit stays plausible, so nothing leaks into the outer wall.',
    'Fix: “What’s new” no longer opens on the very first visit (it covered the buttons).',
  ] },
  { version: '2026.0.39', date: '2026-10-20', items: [
    'Fix (BLOCKER): Click & grow no longer runs over fillets/radii on adaptively meshed scans (e.g. the Multi-Feature demo). The growth is measured against the geometry fitted from the pick circle at the click: refits are only taken if they still describe the seed area, and the allowed normal deviation is estimated weighted by area. The same rule applies to all types.',
    'Slot/circle: a click on a straight wall, an arc or a corner gives the whole wall (the contour is followed all the way round, including across a wide fillet to the face). Add Region on a slot/circle merges the new wall piece and refits.',
    'Fix: re-extraction of a slot with the normal angle on now checks wall points against the wall normal, not the aux-plane normal, so the wall points stay.',
    'Options › Extraction (new): default search distance 1 mm, kept after reload.',
    'Analyze: every value label (zone, envelope, nominal, deviation) can be dragged like a feature label (mouse and touch). Its position is saved; 🔒 brings back automatic placement.',
  ] },
  { version: '2026.0.38', date: '2026-10-20', items: [
    'Click & grow / Auto: one edge-aware normal for every triangle (neighbourhood plane fit that keeps to the face the point lies on) – computed only where growing reaches, so loading is as fast as before; edge coverage and nominals as in 0.37.',
    'Desktop pick mode: while creating a feature (Auto, typed Click & grow, brush, eraser) the mouse no longer moves the view – clicks pick and the mouse wheel changes the pick/brush radius; Space switches to navigation and back.',
    'Islands: every island can be removed, holes too (then shown closed, with “⚠ probably a hole/bore”); the island section is collapsed by default with the count in the first row, wraps without scrolling and becomes a compact list beyond 20.',
    'Fix (F11): re-extraction with “Boundary from: Point selection” keeps the creation selection – repeated re-extracts give the identical point count.',
    'Fix (F15): the data object is opaque by default and ⚙ › Transparent works on desktop. Fix (F13): ⚙ above the navigation cube stays visible during feature creation.',
    'New demo part: Multi-Feature plate (real scan). Faster Auto type selection on large regions.',
  ] },
  { version: '2026.0.37', date: '2026-10-19', items: [
    'Fix (BLOCKER, t106u): Analyze › 🔗 Derive (median line, minimum-zone axis, flatness zone planes) – the confirm button “＋ Add to tree” looked empty: inside the panel a generic button rule set a white background while the text stayed white. Primary buttons in the panel now keep their blue background (desktop and iPhone).',
    'Analyze › Classes: tooltip and docs with an example (10 classes over ±0.05 mm = bands of 0.01 mm; 0 = continuous gradient; blue below, green middle, red above).',
  ] },
  { version: '2026.0.36', date: '2026-10-19', items: [
    'Region growing (Click & grow, ＋ Add region, Auto and growth in extraction) uses a robust normal: for needle triangles (long and thin) the normal is a plane fit over the neighbourhood (1.3 × local edge length, at least 10 points), not the triangle alone – before, a few µm of noise tilted such triangles by > 20° and growing left holes in the middle of a plane. Fit-guided growing takes triangles closer than 3 σ to the growing fit (before 4 σ). Small patches fully enclosed by the region are absorbed. The Normal angle keeps its meaning.',
    'Frozen plane boundary: only the outer contour and real islands (≥ 0.25 mm², not thin) are frozen – no sliver loops.',
    'Training part (beispielteil) re-meshed like a professional scan mesher: near-equilateral triangles ~0.5 mm (before: CAD tessellation with 90 % needle triangles), noise σ 8 µm along the normal, spatially smoothed. Nominal values unchanged. Top plane: 9 boundary loops instead of 352, 0 unselected points in the middle of the face instead of 1913.',
  ] },
  { version: '2026.0.35', date: '2026-10-19', items: [
    'Fix: re-extraction of a plane with a frozen boundary now gives exactly the points of the creation (exclusion distance 0) – before ≈ 1.3 % more: the frozen boundary is the projected selection edge, which zigzags and folds at a rounded rim, so a position-only test took ~800 fillet/rim points (≤ 0.03 mm inside the zigzag edge, within the search distance) and lost ~340 selected ones. The frozen point set (union of all regions after island edits) is now stored with the feature (project file); with an exclusion distance > 0 the result is a subset at least that far inside the boundary.',
  ] },
  { version: '2026.0.34', date: '2026-10-19', items: [
    'Start ribbon redesigned: on desktop all groups side by side (no section switcher, no scrolling down to 1024 px). Features: large Auto, the 8 standard types small in 3 rows (▾ = method), Distance/Angle, ⋯ More = Freeform, Polyline, Torus, Bolt circle.',
    'ONE Properties and ONE Delete act on the current selection – a feature/control or a coordinate system (Properties on a coordinate system = edit). Coordinate Systems group: New 3-2-1 and Activate only; Global, Show all and View along Z stay available in the tree; From datums removed for now (planned: coordinate system from datum features A/B/C).',
    'Mesh Editing: Reduce, Smooth, Magic eraser, Compare, Restore original; ⋯ More = Subdivide; status in the group label.',
    'Quick Access Toolbar in the title bar: ↶ undoes the last mesh edit (also Ctrl+Z), ↷ comes with the global undo. iPhone: section switcher stays, slimmer content, ↶ ↷ at the right end of the switcher row.',
    'View ribbon fits at 1024 px (three small rows when needed).',
    'Fix: the mesh status (“Original” / “n edit(s)”), Undo and Restore original now follow every mesh edit (they were not refreshed before).',
  ] },
  { version: '2026.0.33', date: '2026-10-19', items: [
    'Brush in one step: points, form deviation and std. dev. appear in the panel after every stroke; the green ✓ creates the feature directly (no second confirm window). No outer-contour option for the brush – the feature is the painted area (several patches possible); a re-extraction searches only there.',
    'Slimmer Creation Panel: “All inside boundary” removed – planes always take every point inside the detected contour of the selected/added regions; islands stay listed (remove one with “Not an island”, add one with “＋ Island” and a tap – a disc of the brush diameter). Outlier removal and “Growth limit r” (incl. Shift+wheel) removed from creation. Normal angle under ⚙ Advanced parameters with tooltip and a documentation section with a picture.',
    'Frozen boundary: on ✓ the boundary of a plane is frozen (union of all regions after island edits) and stored with the feature. Re-extraction searches exactly inside it, offset by the exclusion distance – no gaps where an added region closed one, the same point count on every run.',
    'Aux-plane options (Auto / Ring / Plane) appear only after a click actually detected a circle, slot or line.',
    '⚙ view menu always fully visible (opens beside the button when there is no room above, scrolls as last resort); Center on origin (still on the coordinate-system right-click) and ISO (nav cube) removed; new “Transparent” for the data object, amount under Options › Display.',
    'Tree: a click on empty space clears the selection; groups Data and Reference (future home of the CAD model) – 📌 pins a group to the top of the tree.',
    'Feature properties: “Geometric properties ›” – one compact line that opens the read-only info window.',
    'Test page: one feature per item, grouped by release, severity per item.',
    'Remove region on planes works with the always-on contour (removes from the whole selection; ↶ Region restores the exact previous state). Model-lock re-baselined: planes now take every point inside the contour and outlier removal is gone at creation, so plane forms/positions of the reference project changed (e.g. top plane 14 702 → 35 435 points, flatness 0.0708 → 0.0625 mm).',
  ] },
  { version: '2026.0.32', date: '2026-10-19', items: [
    'Fix (blocker): Re-extract and refit of a circle, slot or line with an aux plane keep the feature\'s aux plane – the curve is fitted in that plane (same position, same normal); before, the plane could be re-detected on another face/side and the circle moved down the bore.',
    'Creation Panel (desktop) wider and more compact; Datum directly after the type; “Boundary from” directly visible; Search distance and Exclude raised moved to ⚙ Advanced parameters (Search distance only matters for All inside boundary / Boundary from: fitted geometry, not for plain Create).',
    'Creation Panel › − Remove region: tap a region (bump, burr, wrongly grown strip) to take it out of the selection – grown like Click & grow; on the selected surface itself a brush-size disc. ↶ Region undoes the last add/remove.',
    'Feature properties: top row now has Used points and (with an aux plane) Aux-plane points; aux-plane points are shown in their own colour (blue), independent of the feature points. Also View › ▱ Aux-plane pts and tree right-click › Show aux-plane points.',
    'Feature creation, step 5 – one display: every feature is shown with its smoothed boundary on the fitted surface; the View › Trimmed toggle is gone. The points used in the fit are shown on request: View › ⁘ Used points (all features) or right-click a feature in the tree › Show used points (off by default).',
    'Feature creation, step 6 – aux plane of circles/slots/lines in the Creation Panel: ▱ Auto (detected adjacent face) | ◎ Ring (circle) / ⊂⊃ Band (slot, line) – only the plane points at offset … offset + width from the detected edge, drawn live as a double contour | ▭ Plane – an already measured plane (list or 🎯), the wall points are projected onto it. Auto no longer switches silently to an existing plane.',
  ] },
  { version: '2026.0.31', date: '2026-10-19', items: [
    'Feature creation, step 4 – smoothed boundary: the boundary of a feature is drawn as a smooth contour on the fitted surface instead of the triangle zigzag – in the preview (blue) and on the created plane/cylinder/cone/sphere/torus. Display only; fit and results are unchanged. Tolerance: Feature dialog › ⚙ Advanced (or Creation Panel › Parameters) › Boundary smoothing – empty = automatic (0.7 × mesh edge length, max. 0.5 mm), 0 = off.',
    'Plane › All inside boundary: islands are now detected automatically at creation – ◯ hole/opening, ◎ hole with raised rim or spatter, ▲ local bump, ▮ raised feature – and EXCLUDED from the plane (flatness of the plain face). The Creation Panel lists them (🏝 Islands); tap an island there or in the 3D view → “Not an island” takes its points back into the plane, “Refine ±” grows or shrinks its excluded zone. Replaces the old “Islands” checkbox (existing features keep their behaviour).',
    'New demo part “Islands demo (bolt circle)” (Load sample): plate with a bolt circle, raised rims, spatter, a local bump and a scan gap – for trying islands and the smoothed boundary.',
  ] },
  { version: '2026.0.30', date: '2026-10-19', items: [
    'Feature creation, step 2 – feedback: the preview shows exactly point count, form deviation and standard deviation (sizes and further values after ✓ in the tree and dialog).',
    'Feature creation, step 3 – Create uses the selection as-is: the created feature is a plain fit of ALL selected points (also the aux plane of circles/slots). Outlier removal is no longer applied silently; it is an optional filter under Parameters (off by default). Demo part: form deviations now include the scan noise tails (e.g. top plane 0.044 → 0.071 mm), sizes change by less than 0.001 mm. Existing features keep their values.',
  ] },
  { version: '2026.0.29', date: '2026-10-19', items: [
    'Feature creation, step 1 – selection: the Creation Panel offers 👆 Click & grow | ＋ Add region | 🖌 Brush as the selection method. Add region: every click grows a further region (same intelligence), the union is fitted.',
    'Seed area feedback: the triangles inside the pick circle are highlighted where you click or tap – now also on iPhone (stays with the preview) and including the hole wall next to a plane.',
    'Circle/slot by tapping roughly on the edge: if the tapped face alone does not give wall + aux plane (e.g. a flat facet strip of the hole wall), the extraction restarts from the other side of the edge inside the pick circle – wall points AND aux-plane points, as reliable as Auto.',
    'Feature dialog simpler: re-extraction moved into the collapsed section “⚙ Advanced · Re-extraction”.',
  ] },
  { version: '2026.0.28', date: '2026-10-19', items: [
    'Internal: new feature data model – every feature is a node (name, type, dependencies, datum) with its actual state (Ist: points, fit, aux plane, extraction parameters) underneath; prepared for a nominal state from CAD later. No visible change: all results are identical (checked against 0.27 with 12 features, 19 controls and a coordinate system).',
    'Project files: format version 2. Projects saved with 0.27 or older (and the last autosave) open unchanged and are converted automatically; a project saved with 0.28 cannot be opened by older versions.',
    'Test checklist reorganised by phase: Phase 1 (feature creation) on top with how-to-test steps and expected results, earlier items in a collapsed archive, bug report with severity per item.',
  ] },
  { version: '2026.0.27', date: '2026-10-19', items: [
    'Boundary from “Fitted geometry” (cylinder/cone/sphere/torus) now really is the fitted shape: the created feature keeps all surface points of the zone (demo hole: 6 183 selected → 10 057 of 10 079 wall points) instead of falling back to the selected triangles – also when Auto detection found a circle and the type was switched to Cylinder, and after a refit. Shown as a clean surface with circles at its ends (full 360° for a closed wall, arc for an open one), no polygon outline. The option is also offered in Auto detection before the click; the Dialog shows “Boundary from: Fitted geometry”.',
    'Assigning a datum no longer changes the 3D view: re-rendering the dialog opened the re-extraction section, which started its zone preview (orange points + zone). The section now stays as you left it.',
    'View tab: new section “Annotations” (show/hide all, Reset positions, Point count, Std. dev., Decimals −/+), synced with Options and remembered. Options › Display › Decimal places (default 2): number of decimal places of all displayed values (annotations, panels, tree, status, report and CSV, angles too). Internal values and input fields are not rounded; direction vectors keep at least 5 places.',
    'Options › Tolerances › “Use general tolerance tables (ISO 2768 / ISO 286)” – off by default = tolerances by hand as before 0.24 (no auto-fill, badge, fit field, ribbon group or “Tol. source” column); on = 0.24 behaviour. Project values are kept.',
    'Creation Panel: “Area r” is now “Growth limit r” (region growing stops at this radius around the click; 0 = unlimited) and sits in the collapsible Parameters, which are available before the click too (Auto detection included, with Boundary from). Stale “mouse wheel” hints fixed (Shift+wheel).',
    'Test checklist: shows the real app version, “Test first” section, tolerance tables as an optional section, superseded items marked.',
  ] },
  { version: '2026.0.26', date: '2026-10-19', items: [
    'Help/info overlays on the iPhone: the ✕ is always visible – the "?" help opened during feature creation no longer slides under the ribbon (a jump to a doc section used to scroll the whole layout). Documentation, help, datum info, sample dialog, What\'s new and Properties have a fixed header with a large ✕ and close by ✕, Esc, tapping outside or swiping down. On the phone the help opens as a bottom sheet, so the upper third of the 3D view stays visible.',
  ] },
  { version: '2026.0.25', date: '2026-10-19', items: [
    'No horizontal scrolling in ANY ribbon: on desktop a group that does not fit switches to a compact two-row layout (checked at 1280 and 1400 px – View and Start no longer overflow); on the iPhone every tab wraps into at most two button rows, View gets section chips Views | Display | Panels. All buttons keep their tooltips (feature type buttons got new ones).',
  ] },
  { version: '2026.0.24', date: '2026-10-19', items: [
    'General tolerances (project setting, Controls ribbon): ISO 2768-1 class f/m/c/v for sizes, distances, radii and angles and ISO 2768-2 class H/K/L for flatness/straightness, roundness, perpendicularity, symmetry, parallelism and run-out. Default mK; new controls are filled automatically from the nominal (or actual) size and the feature length.',
    'ISO 286 fits per size control: type e.g. H7 (hole) or g6 (shaft) in the Fit field – Tol+/Tol− follow from the nominal size (IT4–IT12, D…P / d…p, JS/js, up to 500 mm).',
    'Tolerance source shown in Control Properties (badge “ISO 2768-m”, “ISO 286 H7”, “manual”) and as a column in the report/CSV. Typing a tolerance overrides it (manual); ↺ returns to the general tolerance / fit; “Apply to all” refills every non-manual control.',
  ] },
  { version: '2026.0.23', date: '2026-10-19', items: [
    'Global coordinate system in the tree: eye button shows/hides the WCS triad (remembered), right-click › Center on origin; every CS offers triad on/off and Center on origin.',
    'Fix: the extraction zone of a click-grown plane at boundary exclusion 0 now contains exactly the grown points (before it also collected not-grown neighbours on scan meshes – ~27k instead of 14.7k points). All inside boundary (gap filling) is unchanged.',
    'Feature dialog restructured into collapsible sections: Datum on top → ① Point selection → ② Extraction & filters (outlier removal only once) → ③ Fit last.',
    'New fit criteria for all regular features: Minimum zone (Chebyshev), Tangential circumscribed (minimum circumscribed) and Tangential inscribed (maximum inscribed); plane: outer/inner tangent plane. Form per criterion (e.g. roundness LSC/MZC/MCC/MIC) shown in the dialog and Properties; controls, CS, DRF and report follow automatically.',
    'Start ribbon without horizontal scrolling: section chips Features | Coordinate Systems | Mesh editing (remembered); on the iPhone the chips sit on top and the buttons wrap into two rows; short tab label “RE”.',
    'iPhone lasso: the bottom sheets hide while you tap the lasso corners and come back after ✓.',
  ] },
  { version: '2026.0.22', date: '2026-10-19', items: [
    'Central overlay rule: temporary displays belong to the tool/dialog that made them and disappear when you leave it – creation preview, hover sets and pick circle (tool), extraction zone and re-extraction points (feature dialog), colour map/arrows/zones/derive preview (Analyze), DRF triad (selected control). Permanent display only via the View ribbon. Help › “What is shown when”.',
    'Trim zone: in the feature dialog (Extraction) draw a lasso in the 3D view – “Remove inside” or “Keep inside”; trims are stored with the feature and apply on every re-extraction; ↶ undo, 🗑 clear.',
  ] },
  { version: '2026.0.21', date: '2026-10-19', items: [
    'Transparent model now works everywhere (Analyze › Display › Transparent): scan and CAD faces become semi-transparent also without an active analysis; the setting is remembered; clearer tooltips.',
    'Derived features (from Analyze) no longer show empty re-extraction/fit parameter sections; a note explains that they follow their parent automatically.',
    'Axis/position analysis panel redesigned: compact; Hide mesh + Transparent side by side; tolerance zone always drawn; optional 3D value labels for zone (Ø/2 planes + size), envelope Ø, nominal (TED, in the DRF) and deviation; clear zone-shape indicator (Ø cylinder / ∥ 2 planes) instead of the old Ø toggle text; tooltips explain Form bend × and Location offset ×.',
    'Analyze shows only the annotation of the analysed feature. New “Show datum features” (only for controls with datums, default off) shows and highlights the datum features of the control.',
    'Pick radius: in Auto and every Click & grow feature the circle at the cursor (desktop) is the seed area of the region growing – visible from the start; Alt+mouse wheel resizes it (plain wheel zooms, Shift+wheel = analysis area); stepper ◎ r −/＋ in the Creation Panel (phone). For circles/slots it is the window in which the hole-wall/plane transition is searched.',
    'Circle/slot/line: “Aux plane: Auto-detect | Existing plane” in the Creation Panel (also in Auto), pick from the list, 🎯 in the 3D view or the tree; then only the hole wall is clicked.',
    'Properties concept: feature node → Properties = the editable dialog (Start › Properties, double-click in the tree, right-click › Properties…); Actual node → read-only info (points, fit results, statistics) that refreshes after every recompute. Constructed features: change, swap, add or remove source features; dependents recompute.',
  ] },
  { version: '2026.0.20', date: '2026-10-19', items: [
    'Fix: Click & grow on desktop – the mouse wheel changed the analysis area instead of zooming; after a zoom the cursor showed a brush-like circle and growing was limited to it. The wheel now zooms; Shift+wheel changes the analysis area.',
    'Fix: “All inside boundary” via the Creation Panel button now also switches outlier removal off (as the Parameters checkbox does) – before, bumps were dropped again and flatness ignored them.',
    'Desktop navigation pause: press Space in any tool to rotate/pan/zoom freely (indicator “Navigation (Space to resume)”); Space again continues with exactly the same tool, panel and selection. Ignored while typing.',
    'Re-extraction: the zone is exactly the original region by default (lateral extension 0, no hidden margin); Boundary exclusion distance ± (positive shrinks, negative grows the zone); Enter in a field updates the preview at once; button renamed “Apply extraction”.',
    'Extraction zone is only shown while the feature dialog / Creation Panel is open; “Show extraction zone” (dialog checkbox, View › Zone, ⚙ menu) is a remembered global preference.',
    'Cylinder, cone, sphere: “＋ Add region” (union of several clicked regions) and Parameters › “Boundary from: Point selection / Fitted geometry” – a zone around the fitted shape collects all points of the surface; Boundary exclusion distance ± shortens/extends it.',
    'Datum controls: new controls start with only the Primary slot (required, no automatic prefill); Secondary appears after Primary, Tertiary after Secondary.',
    'Coordinate system creation: three slots Primary / Secondary / Tertiary, each with a geometry and an Axis (±X/±Y/±Z); smart defaults (primary plane normal → +Z out of the material, secondary → X, tertiary → remaining axis); the triad follows each step; Flip and Rotate 90° buttons; origin/offsets under Advanced.',
  ] },
  { version: '2026.0.19', date: '2026-10-18', items: [
    'Re-extraction: ONE search region instead of three distances – “Search distance ± [mm]” (thickness normal to the geometry, also the band of All inside boundary, now a checkbox) and, under Advanced, “Lateral extension [mm]” (beyond the actual contour; empty = automatic). Old projects are migrated. Creation Panel uses the same term.',
    '“Show search region” draws a closed body: plane → prism with side faces along the contour, cylinder/cone → shell with end rings, circle/slot → closed ring body, line → closed tube, sphere/torus → shell.',
    '“σ filter (n·σ)” renamed to “Exclude outliers beyond [n × RMS]” (0 = off, keep all points); tooltip explains that the points with the largest deviation are removed.',
    'iPhone keypad without minus: numeric fields now accept “,” and “.”; fields that may be negative (TEDs, nominal, Tol+, Tol−, CS offsets, construction parameters) get a ± button that flips the sign; magnitude fields (± bands, search distance, zone tolerances, radii) drop a typed sign. Tol−: a plain number is the minus deviation, ± makes it “+”.',
    '“Exclude raised” has a clear tooltip and a “?” that opens the new documentation section “All inside boundary & Exclude raised” with an explanatory picture; Re-extraction offers Exclude raised too. Fit parameters use the same terms (Search distance ±, Exclude outliers beyond n × RMS).',
    'Actual geometry info (type, method, points, RMS, flatness, max ±, XYZ, IJK, aux plane) moved out of the Dialog into ⓘ Properties… (right-click / long-press in the tree, or the link in the Dialog). The Dialog keeps extraction and fit parameters.',
    'Fix (high priority): “All inside boundary” on plates with edge fillets / side walls – the outer contour is now the boundary of the grown region itself (interior holes/islands filled), never beyond it; near the outer edge points with strongly deviating normals are rejected. Walls and fillets no longer enter the plane (before e.g. flatness 3.049 instead of ~0.1).',
    'Search distance default for All inside boundary is automatic: 3 × RMS of the region-grown fit, at least 0.1 mm (field empty = “auto …”), instead of 2 mm.',
    'Unified extraction parameters – identical in the Creation Panel (new collapsible “Parameters” section, compact on phones) and in the Re-extraction (Dialog): Use outer contour, Include detected islands, Boundary exclusion distance [mm], Search distance ± (lateral extension under Advanced), Normal angle (checkbox + value), Outlier removal (checkbox + n × std. dev. – unchecked = nothing removed). New docs section with picture.',
    'Live preview: every parameter change updates the preview (points, contour, search region) immediately in the background, confirmed by a short “updated” badge. Re-extraction shows points/RMS/flatness before applying; “Apply re-extraction” only commits.',
    'Phone layout: the Dialog is a compact bottom panel (max ~45 % height) so the 3D view stays visible above it; on desktop it stays beside the 3D view.',
  ] },
  { version: '2026.0.18', date: '2026-10-18', items: [
    'Tester checklist page: Help › ☑ Test checklist (also linked at the top of the documentation) opens test.html – status per item, comments, copy the result; works in iPhone Safari.',
  ] },
  { version: '2026.0.17', date: '2026-10-18', items: [
    'Fix: TED suggestions are computed in the same datum frame as the evaluation (contact datums). Before, they came from the least-squares datums, so an accepted suggestion could show a position error (e.g. 1.966 NOK) instead of ~0. If you confirmed (✓) suggestions in 0.16, clear those fields once to get the corrected suggestion.',
    'TED fields are labelled by drawing meaning (“from B”, “from C”); the tooltip shows the DRF axis and its direction in the display CS, and a DRF triad is drawn while the control is selected.',
    'Fix: “All inside boundary” keeps interior islands (spatter rings around holes, bump patches, strips next to slots). Band 2 mm plus the tips of taller bumps; the outer contour is drawn as a bold blue line; raised features (boss, sphere, pad) show in magenta and stay in unless you choose ⛰ Exclude raised.',
    'Circle / slot / line: Creation Panel now has ▱ Full plane | ◎ Local ring (with gap/width) for the aux plane, plus ⬚ All inside boundary for the full aux plane – live preview.',
    'Ⓜ/Ⓛ bonus made explicit: “tol 0.100 + bonus 0.030 = 0.130” in table, Control Properties, annotation and Analyze; per-hole table shows the mating size; tooltip explains hole/shaft, mating size vs Gauss Ø, MMC/LMC and why there is no bonus; bonus capped at the size tolerance range. Fix: a pattern on a bolt circle was shown as a single circle position.',
    'Position on a circle (or slot): only the fitted centre counts; the zone is a cylinder Øt perpendicular to the circle’s auxiliary plane at the TED point (as in PolyWorks); value = 2 × centre offset. New Analyze view “Circle position”: nominal point, actual centre, zone cylinder, offset arrow with value, Location × exaggeration, DRF triad.',
    'Annotations: a dragged annotation stays pinned (🔒); tap the 🔒 to unpin. View › ↺ Reset positions (also in the ⚙ menu): selected or all.',
    'Phones: nav cube, ⚙ menu and CS indicator stay visible above an open Control Properties panel.',
    'The 0.16 preview features are finished and verified on desktop and iPhone:',
    'Ⓜ/Ⓛ and patterns: per-hole table (Ø, t + bonus, permitted, margin) in Control Properties and the analysis panel; ▶ marks the hole with the smallest margin, which decides OK/NOK.',
    'Pattern position in the axis view: each hole is shown against its own nominal axis (after the best fit of the pattern) with its permitted zone; the label names the hole (k of n), bonus and margin.',
    'Datum slots (primary → secondary → tertiary, with Ⓜ/Ⓛ) also in the analysis panel – changes recompute immediately.',
    'Analyze closes an open construction mode without preview (the analysis panel was hidden behind it).',
  ] },
  { version: '2026.0.16', date: '2026-10-18', items: [
    'TEDs: the actual value is pre-filled as a suggestion (grey, italic) – computed but flagged “Nominal unconfirmed” until you tick ✓ (or ✓ all) or type the drawing value. Also for θ/φ and the angularity angle.',
    'TED fields follow the situation: only coordinates ⟂ to the axis that the datums lock are required; along the axis not shown; free directions greyed as not applicable – each with a tooltip why.',
    'Datum reference frame as slots: primary → secondary → tertiary dropdowns of the defined datums (no more typing A|B|C).',
    'Creation Panel (Action Bar while creating a feature): assign a datum label directly.',
    'Planes: “All inside boundary” – region growing gives the outer contour, then all points inside it within a band are used (bumps, spatter, burrs, craters for flatness); openings and walls stay out. Also in the Feature dialog and Re-extraction.',
    'Axis view: ▭ Zones and ◎ Envelope toggles; the envelope (minimum-zone cylinder around the median line) is drawn in purple.',
    'Analyze hides annotations of unrelated features (🏷 Show other annotations); restored on exit.',
    'Help/docs overlay: big ✕, tap outside or Esc closes it (iPhone).',
    'Also included (preview of the next release, still being polished): bolt-circle pattern position (CZ/SZ), pattern as datum, free datum DOF, Ⓜ/Ⓛ bonus and datum shift, Polyline feature and Derive feature from Analyze, Hide mesh in the axis view.',
  ] },
  { version: '2026.0.15', date: '2026-10-18', items: [
    'Datums per ISO 5459: tangent plane (minimax, outside the material), maximum inscribed cylinder for holes, minimum circumscribed for shafts; secondary/tertiary constrained to the previous datums; 3σ spike filter for scan data. Controls › Datum simulation (ISO 5459 / least squares) and Datum info. Note: values of existing projects can change.',
    'Oblique nominal directions: Position accepts TED angles θ (from Z) and φ (about Z) in the datum system – no snapping to the nearest axis.',
    'Orientation zone shape: Ø button per control for axes (cylinder zone) vs. two parallel planes; sensible defaults per case.',
    'Axis view: median line coloured by its deviation (0 … t/2) with a colour bar in the legend.',
  ] },
  { version: '2026.0.14', date: '2026-10-18', items: [
    'Axis analysis: the median line is drawn at its true location; only its bend is exaggerated (Form ×). Nominal axis and tolerance zone are drawn separately; the position offset is a labelled arrow; optional Location × is always labelled.',
    'TED (basic dimensions) are no longer prefilled: fields are empty and required, the control shows “Nominal missing” until they are entered. “Use actual as nominal” is in the ⋯ menu.',
    'Analyze per control: tree right-click › Analyze (one entry per control), Analyze › Per control picker, ◐ button and right-click in the Controls list. One control at a time; tolerance and TED editable live in the Action Bar.',
    'New control “Straightness of axis” (cylinder/cone) with minimum-zone evaluation (zone may tilt). Perpendicularity, parallelism, angularity and coaxiality of axes now use the derived median line in the table too – same values as the axis view.',
  ] },
  { version: '2026.0.13', date: '2026-10-16', items: [
    'Docs: new pages “Derived median line” and “Datum reference frame (A|B|C) and position” with illustrations.',
  ] },
  { version: '2026.0.12', date: '2026-10-16', items: [
    'New sample: CAD surface model (IGES, 138 faces) – opens directly in CAD trimming.',
    'CAD trimming fixes: right-click no longer adds an extra point before closing the polygon; double-click/tap no longer creates duplicate points; Enter closes the polygon like ✓; boundary offset faster on faces with many edges (no corner spheres at smooth joints).',
    'Control table: Position of cylinders/cones is now evaluated on the derived median line (section centres) instead of the axis end points.',
  ] },
  { version: '2026.0.11', date: '2026-10-15', items: [
    'Re-extraction: the search region now follows the geometry (prism over a plane’s contour, shell for cylinder/cone/sphere/torus, band for circle/slot, tube for line) and can be shown as a transparent body before running.',
    'Axis analysis: derived median line (sections ⟂ fitted axis), floating zone for orientation, position against the full datum reference frame incl. basic dimensions, median-line straightness; side view by default.',
    'Trimmed display for circles, slots and lines (only the covered arc/segment) and tori.',
    'Coordinate systems: steps can be filled in any order. Deleting a feature removes what is computed from it (provenance); aux-plane references are kept.',
  ] },
  { version: '2026.0.10', date: '2026-10-15', items: [
    'Analyze › Axis analysis: cylinder/cone axis vs. the nominal axis from the datum (perpendicularity, parallelism, position, coaxiality): exaggerated tilt, section centres, tolerance cylinder and zone envelope.',
    'Re-extraction of features (max. distance, n·σ filter, normal angle, margin) with provenance in the dialog; right-click › Re-extract.',
    'Trimmed geometry: planes, cylinders, spheres, cones shown over their selected points with contour (View › Trimmed).',
    'Coordinate systems: “Constrained DOF” checkboxes per step. Line: local band aux plane. Start ribbon: split buttons with the method menu.',
  ] },
  { version: '2026.0.9', date: '2026-10-15', items: [
    'New default demo model: form deviation demo (loads on first start). Sample gallery: form deviation demo and shaft/flange.',
    'Feature dialog shows the provenance (method, seed point, extraction parameters, aux plane, anchor points). Anchor circle from exactly 3 points.',
  ] },
  { version: '2026.0.8', date: '2026-10-15', items: [
    'Options moved into the Home tab; new Help › Documentation with workflows and demo-part images.',
    'Auto-detect: clicks on a rim between a face and a hole wall segment the neighbourhood into plane + cylinder (fewer misdetections).',
    'Circle/slot: auxiliary plane “Local ring” (annulus / stadium band with gap and width) besides the full plane. Plane: several seed regions merged into one plane.',
    'Analyze: color scale centred on the form-zone mid (ISO 1101), automatic range zone/2 or t/2, custom centre/range/classes, thick color-coded arrows, form-zone surfaces, explanations.',
    'Cut polyline: close the polygon on the first point (snap highlight), by right-click or ✓; then choose the side.',
    'New Start ribbon after Home: Features, Coordinate Systems and Mesh editing in one ribbon. One feature list (incl. Distance, Angle, Bolt circle); method buttons in the dialog: From polygon model | Construction | Anchor | From CAD reference (later).',
    'Anchor: create point/line/plane/circle/sphere/cylinder/cone from the minimum number of clicked points; distance between two clicked points. Line through two centers (circle, slot …), angle between lines, planes, axes and slots.',
    'Coordinate systems: named “Coordinate System” consistently; auto-filled origin entries are marked “auto: reason”, never overwrite your choice, with a help section explaining the 3-2-1 logic.',
    'Action Bar is the name of the strip at the bottom of the 3D view; ☰ panels menu in the 3D view restores closed panels; more tooltips.',
  ] },
  { version: '2026.0.7', date: '2026-10-15', items: [
    'Constructed features (31 constructions): points (intersections, closest point, centers, cone apex, projections, midpoint, centroid), lines/axes, planes (best-fit, 3 points, offset, mid-plane, tangent …), circles (sections, best-fit, projection), cylinder, best-fit sphere, bolt-circle pattern with pitch deviation, angle.',
    'Create dialogs: method choice “From polygon model” or “Construction”; inputs picked in the 3D view or tree; chain icon 🔗; automatic recompute when a parent changes.',
  ] },
  { version: '2026.0.6', date: '2026-10-15', items: [
    'Coordinate Systems ribbon: 3-2-1 coordinate systems (primary, secondary, origin), tree group, one active system, lower-right indicator, triads; recomputed when features change; coordinates are output in the active system.',
    'Version numbers: YEAR.0.N, shown in Help and What\'s new.',
  ] },
  { version: '2026.0.5', date: '2026-10-15', items: [
    'English user interface (all texts centralised for later translations).',
    'One Action Bar (bottom of the 3D view) for every tool and preview: mode controls, statistics and ↶ ↷ ✕ ✓.',
    'Dialog shows the selected object (tree or 3D pick); panels can be closed and resized.',
    'Tree groups collapsible with visibility per group; geometry and annotation visibility per feature and for all.',
    'Analyze ribbon: deviation color map, whiskers with exaggeration, transparent model.',
    'Distances: pick two features, choose 3D/X/Y/Z, drag the dimension; value in an annotation.',
    'New feature: Line (edge between two faces, choose the auxiliary plane).',
    'Form and orientation controls use a single tolerance zone 0…t.',
    'Reverse-engineering tools moved to their own ribbon (work in progress / paused).',
    'Right-click menu (properties, color, center view, analyze, visibility); view options for feature colors and annotations.',
  ] },
  { version: '2026.0.4', date: '2026-10-15', items: ['CAD export keeps the face orientation (STEP and IGES).', 'Progress indicator for all long operations.', 'Much faster, parallel triangle reduction; max. edge length and min. angle.'] },
];
const KEY = 'mw-seen-rev';
export function showWhatsNew() {
  const el = document.createElement('div'); el.id = 'whatsnew';
  el.innerHTML = `<div class="wn-box" role="dialog"><div class="ov-top"><h3>${t("What's new")}</h3><button class="ov-x" data-x title="${t('Close')}">✕</button></div><p class="note">${versionText()}</p>
    ${CHANGELOG.map((c) => `<h4>${c.version} <span class="sub">· ${c.date}</span></h4><ul>${c.items.map((i) => `<li>${t(i)}</li>`).join('')}</ul>`).join('')}
    <div class="row"><button class="btn primary" data-ok>${t('OK')}</button></div></div>`;
  const close = () => el.remove();
  el.querySelectorAll<HTMLButtonElement>('[data-ok], [data-x]').forEach((b) => (b.onclick = close));
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  bindEscClose(el, close); bindSwipeClose(el.querySelector('.wn-box')!, close, el.querySelector('.wn-box'));
  document.body.appendChild(el);
}
// 0.40: snapshot at module load – the app writes its own mw-* keys during start-up, which made first-time visitors look like returning users
const HAD_DATA = (() => { try { return Object.keys(localStorage).some((k) => k.startsWith('mw-') && k !== KEY); } catch { return false; } })();
/** Show the changelog once per new revision (only for returning users). */
export function maybeShowWhatsNew() {
  try {
    const seen = localStorage.getItem(KEY);
    // returning user = stored revision differs, or app data from an earlier version without the key
    const returning = seen ? seen !== BUILD.version : HAD_DATA;
    localStorage.setItem(KEY, BUILD.version);
    if (returning && BUILD.version !== 'dev') showWhatsNew();
  } catch { /* ignore */ }
}
