# Distance and angle calculation

As of MessWerk 3D, version 2026.0.70.1. This note describes what the code computes and how the dimension is drawn. The numbers are in `src/core/dimpair.ts` (`measurePair`), `src/core/features.ts` (`computeDistance`, `measuredValue`) and `src/core/construct.ts` (angle `an-2`). The dimension plane is in `src/core/dimplane.ts`. Free placement (four angle sectors, pulling out, the four handles) is in `src/core/dimplace.ts`. Distances lie in a principal plane. The angle arc lies in the plane perpendicular to the intersection line. The drag direction picks the sector; the radius follows the pointer with no upper limit. The vertex stays put.

## Dimension plane

The dimension plane is one of the three principal planes of the **active coordinate system**:

| Plane | Normal |
| --- | --- |
| XY | Z axis |
| XZ | Y axis |
| YZ | X axis |

Without an active system these are the world axes.

On creation the plane whose normal points most strongly along the view is chosen: the largest `|dot(view direction, normal)|`. Another plane takes over only when it leads by at least 0.08 (`PLANE_DOMINANCE`). Near the boundary the previous plane stays. The dialog can set XY, XZ or YZ directly. After confirm, the plane normal is stored on the feature (`dim.plane` or `ang.plane`) and no longer follows the view.

The offered components are **3D** and only the two axes that lie in the plane. Example: plane XY offers 3D, X, Y. The axis perpendicular to the plane is not offered.

## Anchor points of the drawing

Extension lines start at the feature’s anchor point:

- Plane: centre of mass (`center`, the centre of the fitted plane)
- Circle, slot, sphere, point: centre (`center`)
- Cylinder, cone, line: the point on the axis closest to the other feature. For the second axis feature that is the foot of the common perpendicular on this axis; otherwise the foot of the perpendicular from the other feature’s centre onto the axis. Parallel axes use their own centre.

These points are projected into the dimension plane (along the plane normal, the plane through the midpoint of the measured segment). When the anchor is not in the plane, **only** the perpendicular onto the plane is dashed. The extension line in the plane is solid and stays visible. Small points at the anchors show where on the feature the measurement is taken.

The dimension line lies in the plane, parallel to the measured direction. When the measured direction lies in the plane, the line has the length of the calculated value (signed). When it does not, the line is the projection of the measured segment; the label still shows the calculated value. Dragging an extension line lengthens it. Dragging the dimension line moves it with no limit and can extend it past the extension lines. The point on the dimension line is the anchor: it slides along the line, a leader joins it to the label box, and the box can be placed freely. The number without a box stays on the dimension line, even when the box is hidden. The value is a screen label and stays parallel to the screen.

Real planes are never exactly parallel. The drawing does not divide by the angle and does not collapse into a short connector: both anchors are projected, and the dimension line stays finite.

## Point to point

Circle, slot, sphere and point use the centre. The 3D distance is the length of `centre B − centre A`.

X, Y and Z are the absolute components of that vector in the active coordinate system (`|D[0]|`, `|D[1]|`, `|D[2]|` after rotation into the system). It is not projected into the dimension plane a second time: the offered axis already lies in the plane, and its component is the component of the measured vector.

## Point to plane

The point (centre of a point, sphere, circle or slot) is dropped perpendicularly onto the plane. The distance is the length of that perpendicular. The extension lines are solid while the perpendicular lies in the chosen dimension plane.

## Plane to plane

Normals are treated as parallel when `|dot| > 1 − 1e−6`.

- Parallel: distance from the centre of the **second** plane onto the **first** plane. For parallel planes that is the same length the other way around. It is drawn with extension lines.
- Not parallel: both distances are formed (centre B onto plane A, and centre A onto plane B). The smaller one is kept. The rule on the feature is therefore “non-parallel planes — closest”.

The angle of two planes is the angle between the normals (see below), not an edge.

## Plane to cylinder, plane to circle

Plane and circle or slot: perpendicular from the centre onto the plane.

Plane and cylinder, cone or line:

- Axis parallel to the plane (`|dot(axis, normal)| < 1e−3`): distance of the axis from the plane, with extension lines.
- Axis not parallel: distance of the **axis centre** from the plane. The intersection of the axis with the plane would be 0 and is not used, so an existing centre-to-plane value does not collapse. The rule is “axis point to plane”.

The drawing still starts the extension line at the nearest axis point (the foot of the perpendicular from the other anchor onto the axis), not necessarily at the axis centre. The number and the start of the extension line can therefore differ when the axis intersects the plane.

## Axis to axis

Shortest distance of the two lines (common perpendicular).

- Nearly parallel (`|dot of the directions| > 1 − 1e−6`): distance of the parallel lines. The foot lies on the first axis at its centre; the second point is the matching point on the second axis.
- Skew: the two feet of the common perpendicular. The number is the same shortest distance in both cases.

## Angle

Construction `an-2`. The direction of a plane is its normal; otherwise it is the axis direction (line, slot, circle, cylinder, cone).

The stored angle is the acute angle

`acos(min(1, |dot of the unit directions|))` in degrees.

Plane against line, cylinder, cone, circle or slot: `90° −` that angle (the angle between the line and the plane).

Three check features are created from it, each with its own nominal, tolerance and deviation:

| Variant | Value | Check feature |
| --- | --- | --- |
| Acute | x | Angle value |
| 180−x | 180 − x | Angle 180 |
| 360−x | 360 − x | Angle 360 |

The deviation is measured minus nominal of the same variant.

The vertex is fixed. Plane–plane: the point on the intersection line closest to the two centres; the arc lies in the plane perpendicular to that line. Plane–axis and axis–axis: the intersection, or the midpoint of the common perpendicular when the lines do not meet. Lines, slot axes, and axes of circle, cylinder, cone and torus follow the same rule. Both legs are lines through the vertex, solid and visible, and can be extended past the arc. When a direction collapses in the chosen plane, the plane perpendicular to the intersection line is used so that a leg is not missing.

The arc opening is the displayed angle (x, 180−x or 360−x), so the symbol and the number agree. Dragging the arc sets the radius to the pointer’s distance from the vertex, with no upper limit, and picks the sector under the pointer: the measured angle, the opposite vertex angle, or one of the two adjacent angles 180−x. The vertex and the plane stay put; the arc does not jump. 360−x stays until it is chosen itself (Alt, double-tap, or the button). The point on the arc is the anchor of the leader to the label box. The number without a box stays on the arc. After the view is rotated, the arc stays on the edge.

## Components in the dimension plane

The dimension line of an axis component runs along that axis of the active system. When the axis lies in the dimension plane, the line length is the signed component of the measured vector. The label shows the absolute value. The other component in the plane is in the extension lines, not in the dimension line.
