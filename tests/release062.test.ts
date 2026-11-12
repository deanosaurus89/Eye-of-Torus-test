// 2026.0.62: the dimension line retracts, the cube snaps to the nearest view, one distance control drives the display, the band preview matches the side.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/linalg';
import { distanceComponent } from '../src/core/dim';
import { arcEnds, extensionsForValue } from '../src/core/dimplace';
import { contourOffset, lineBandLoop, zoneLoops } from '../src/core/auxzone';
import { keepFirstDistanceControls } from '../src/core/features';
import { snapAxisView } from '../src/core/viewsnap';
import type { FitResult } from '../src/core/fit';

const plane = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] } as unknown as FitResult;
const circle = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 10 } as unknown as FitResult;

describe('2026.0.62 dimension line retracts with the value', () => {
  it('drops the overhang once the value is back between the witnesses', () => {
    const span = 40;
    const outside = extensionsForValue(1.6, span);
    expect(outside.extEnd).toBeCloseTo(0.6 * span);
    const back = extensionsForValue(0.5, span);
    expect(back).toEqual({ extStart: 0, extEnd: 0 });
    // The drag stores this result. It must not keep the longer line from the previous position.
    expect(back.extEnd).toBeLessThan(outside.extEnd);
    expect(arcEnds(1.6)).toEqual([0, 1.6]);
    expect(arcEnds(0.4)).toEqual([0, 1]);
    expect(arcEnds(-0.25)).toEqual([-0.25, 1]);
  });

  it('assigns the current overhang in the value drag and does not keep the old one', () => {
    const src = readFileSync(new URL('../src/app/distance.ts', import.meta.url), 'utf8');
    expect(src).toContain('t.place.extStart = cover.extStart');
    expect(src).toContain('t.place.extEnd = cover.extEnd');
    expect(src).not.toContain('Math.max(g.extStart0');
    expect(src).not.toContain('Math.max(g.extEnd0');
  });
});

describe('2026.0.62 navigation cube snaps to the nearest axis view', () => {
  it('turns a slightly rotated top view onto +Z and keeps the up axis with the least roll', () => {
    const from: Vec3 = [0.25, 0.1, 1];
    const up: Vec3 = [0.98, 0.15, -0.2];
    const snap = snapAxisView([0, 0, 1], from, up);
    expect(snap.dir[2]).toBeGreaterThan(0.99);
    expect(Math.abs(snap.dir[0])).toBeLessThan(1e-6);
    expect(Math.abs(snap.dir[1])).toBeLessThan(1e-6);
    expect(snap.up[0]).toBeGreaterThan(0.9);
  });

  it('uses the active coordinate system, not the world axes', () => {
    const axes: [Vec3, Vec3, Vec3] = [[0, 1, 0], [-1, 0, 0], [0, 0, 1]];
    const snap = snapAxisView([0, 1, 0], [0.1, 1, 0.2], [0, 0, 1], axes);
    expect(snap.dir[1]).toBeGreaterThan(0.99);
    expect(Math.abs(snap.dir[0])).toBeLessThan(1e-6);
    expect(snap.up[2]).toBeGreaterThan(0.9);
  });
});

describe('2026.0.62 one distance control drives the display', () => {
  it('keeps the first ticked distance and drops the later ones', () => {
    const controls = [
      { id: 1, kind: 'Abstand 3D', featureIds: [7] },
      { id: 2, kind: 'Abstand Z', featureIds: [7] },
      { id: 3, kind: 'Ebenheit', featureIds: [7] },
      { id: 4, kind: 'Abstand X', featureIds: [8] },
    ];
    const migrated = keepFirstDistanceControls(controls);
    expect(migrated.controls.map((c) => c.id)).toEqual([1, 3, 4]);
    expect(migrated.byFeature.get(7)).toBe('3D');
    expect(migrated.byFeature.get(8)).toBe('X');
  });

  it('shows the component that stays ticked, so the readout changes with the switch', () => {
    const delta: Vec3 = [3, 4, 12];
    const kept = keepFirstDistanceControls([
      { id: 1, kind: 'Abstand Z', featureIds: [1] },
      { id: 2, kind: 'Abstand 3D', featureIds: [1] },
    ]).byFeature.get(1)!;
    expect(kept).toBe('Z');
    expect(distanceComponent(delta, kept)).toBeCloseTo(12);
    expect(distanceComponent(delta, '3D')).toBeCloseTo(13);
  });
});

describe('2026.0.62 band preview uses offset and width on the detected side', () => {
  it('draws the inside ring from radius − offset inward by the width', () => {
    const [near, far] = zoneLoops(circle, plane, 0.5, 3, 48, 'in');
    for (const p of near) expect(contourOffset(circle, plane, p)).toBeCloseTo(-0.5, 6);
    for (const p of far) expect(contourOffset(circle, plane, p)).toBeCloseTo(-3.5, 6);
  });

  it('draws a slot band on the inside at the same offsets', () => {
    const slot = { type: 'Langloch', center: [0, 0, 0], normal: [0, 0, 1], direction: [1, 0, 0], length: 30, width: 10, radius: 5 } as unknown as FitResult;
    const [near, far] = zoneLoops(slot, plane, 0.5, 3, 48, 'in');
    for (const p of near) expect(contourOffset(slot, plane, p)).toBeCloseTo(-0.5, 6);
    for (const p of far) expect(contourOffset(slot, plane, p)).toBeCloseTo(-3.5, 6);
  });

  it('draws the outside ring from radius + offset outward by the width', () => {
    const [near, far] = zoneLoops(circle, plane, 0.5, 3, 48, 'out');
    for (const p of near) expect(contourOffset(circle, plane, p)).toBeCloseTo(0.5, 6);
    for (const p of far) expect(contourOffset(circle, plane, p)).toBeCloseTo(3.5, 6);
  });

  it('draws a line band on the chosen side at the same offsets', () => {
    const line = { type: 'Linie', center: [0, 0, 0], direction: [1, 0, 0], length: 20 } as unknown as FitResult;
    const out = lineBandLoop(line, plane, 0.5, 3, 'out');
    const inn = lineBandLoop(line, plane, 0.5, 3, 'in');
    expect(out.map((p) => p[1])).toEqual([0.5, 0.5, 3.5, 3.5]);
    expect(inn.map((p) => p[1])).toEqual([-0.5, -0.5, -3.5, -3.5]);
  });
});
