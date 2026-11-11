import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dot, norm, sub, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';
import { buildDimGeometry } from '../src/core/dim';
import { computeDistance } from '../src/core/features';
import { measurePair } from '../src/core/dimpair';
import { angleVariantFromCursor } from '../src/core/anglepick';
import { applyDimView, dimViewName, planesForView, viewsForFeature, type DimView } from '../src/core/dimview';
import { importAcceptAttribute, nameForFormat, sniffImport } from '../src/core/importkind';
import { parseByName, parseSTL } from '../src/core/io';
import { buildReport, reportCSV, reportHTML } from '../src/core/report';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
const fit = (over: Partial<FitResult> & { type: FitResult['type'] }): FitResult => ({ center: [0, 0, 0], normal: [0, 0, 1], ...Z, ...over });
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

describe('2026.0.57 import filter and content detection', () => {
  it('omits accept on iOS and keeps extensions plus a generic MIME elsewhere', () => {
    expect(importAcceptAttribute('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBeNull();
    expect(importAcceptAttribute('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBeNull();
    expect(importAcceptAttribute('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'MacIntel', 5)).toBeNull();
    const desk = importAcceptAttribute('Mozilla/5.0 (Windows NT 10.0)', 'Win32', 0)!;
    for (const token of ['.stl', '.ply', '.obj', '.stp', '.step', '.igs', '.iges', '.xyz', '.txt', '.csv', 'application/octet-stream'])
      expect(desk).toContain(token);
  });

  it('detects STEP, IGES, PLY, OBJ, CSV and a Scaniverse point STL by content', () => {
    const step = new TextEncoder().encode('ISO-10303-21;\nHEADER;\nENDSEC;\n');
    expect(sniffImport('Download', step)).toMatchObject({ kind: 'reference', format: 'step' });
    expect(nameForFormat('Download', 'step')).toBe('Download.stp');
    const iges = new Uint8Array(80);
    iges.fill(32); iges[72] = 'S'.charCodeAt(0);
    expect(sniffImport('noext', iges)).toMatchObject({ kind: 'reference', format: 'iges' });
    expect(sniffImport('cloud.ply', new TextEncoder().encode('ply\nformat ascii 1.0\n'))).toMatchObject({ kind: 'mesh', format: 'ply' });
    expect(sniffImport('part.obj', new TextEncoder().encode('v 0 0 0\nv 1 0 0\nf 1 1 1\n'))).toMatchObject({ kind: 'mesh', format: 'obj' });
    const csv = new TextEncoder().encode('1,2,3\n4,5,6\n');
    expect(sniffImport('points.csv', csv)).toMatchObject({ kind: 'mesh', format: 'csv' });
    const mesh = parseByName('points.csv', csv.buffer.slice(csv.byteOffset, csv.byteOffset + csv.byteLength) as ArrayBuffer);
    expect(mesh.positions.length).toBe(6);
    expect(mesh.indices.length).toBe(0);
    expect(sniffImport('notes.txt', new TextEncoder().encode('hello this is not a model\n'))).toMatchObject({ kind: 'reject' });

    const n = 4;
    const buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
    dv.setUint32(80, n, true);
    for (let t = 0; t < n; t++) {
      const o = 84 + 50 * t + 12;
      for (let k = 0; k < 3; k++) { dv.setFloat32(o + 12 * k, t + 1, true); dv.setFloat32(o + 12 * k + 4, 2, true); dv.setFloat32(o + 12 * k + 8, 3, true); }
    }
    const bytes = new Uint8Array(buf);
    expect(sniffImport('scaniverse-points', bytes)).toMatchObject({ kind: 'mesh', format: 'stl' });
    const cloud = parseSTL(buf, 'scaniverse');
    expect(cloud.indices.length).toBe(0);
    expect(cloud.positions.length).toBe(n * 3);
    expect(cloud.positions[0]).toBe(1);
  });
});

describe('2026.0.57 dimension pairs', () => {
  it('keeps the locked centre and plane distances', () => {
    const pl = fit({ type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] });
    const cyl = fit({ type: 'Zylinder', center: [10, 5, 7], normal: [0, 0, 1] });
    const sph = fit({ type: 'Kugel', center: [13, 9, 7], normal: [0, 0, 1] });
    expect(computeDistance(cyl, sph).distance).toBeCloseTo(5);
    const d = computeDistance(pl, cyl);
    expect(d.distance).toBeCloseTo(7);
    expect(d.p1).toEqual([10, 5, 0]);
    expect(d.dimPair).toBe('plane-axis');
    expect(d.dimStyle).toBe('connector');
    expect(computeDistance(cyl, pl).delta![2]).toBeCloseTo(-7);
  });

  it('draws witness lines for coplanar circles and a short connector for offset and tilted circles', () => {
    const a = fit({ type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 4 });
    const coplanar = fit({ type: 'Kreis', center: [12, 5, 0], normal: [0, 0, 1], radius: 3 });
    const flat = measurePair(a, coplanar);
    expect(flat.pair).toBe('circle-circle');
    expect(flat.style).toBe('witness');
    expect(Math.abs(flat.plane![2])).toBeCloseTo(1);
    expect(computeDistance(a, coplanar).distance).toBeCloseTo(13);
    const g = buildDimGeometry(flat.p1, flat.p2, [1, 0, 0], 12, flat.plane!, 6, 0.5, 0.4, 0.5, 'witness');
    expect(g.connector).toBeUndefined();
    expect(len(sub(g.w1[0], flat.p1))).toBeGreaterThan(0.05);

    const offset = fit({ type: 'Kreis', center: [8, 0, 6], normal: [0, 0, 1], radius: 3 });
    const off = measurePair(a, offset);
    expect(off.pair).toBe('circle-offset');
    expect(off.style).toBe('connector');
    expect(computeDistance(a, offset).distance).toBeCloseTo(10);
    const c = buildDimGeometry(off.p1, off.p2, [0.8, 0, 0.6], 10, off.plane!, 6, 0.5, 0.4, 0.5, 'connector');
    expect(c.connector).toBe(true);
    expect(c.d1).toEqual(off.p1);
    expect(c.d2).toEqual(off.p2);
    expect(len(sub(c.w1[0], c.w1[1]))).toBe(0);
    expect(len(sub(c.w2[0], c.w2[1]))).toBe(0);

    const tilted = fit({ type: 'Kreis', center: [10, 0, 4], normal: [0, 1, 0], radius: 3 });
    const tilt = measurePair(a, tilted);
    expect(tilt.pair).toBe('circle-tilted');
    expect(tilt.style).toBe('connector');
  });

  it('uses the normal distance for parallel planes and the closer pair when they are not parallel', () => {
    const a = fit({ type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] });
    const b = fit({ type: 'Ebene', center: [4, 2, 9], normal: [0, 0, 1] });
    const parallel = measurePair(a, b);
    expect(parallel.pair).toBe('plane-plane');
    expect(parallel.style).toBe('witness');
    expect(computeDistance(a, b).distance).toBeCloseTo(9);

    const side = fit({ type: 'Ebene', center: [0, 0, 100], normal: [1, 0, 0] });
    const near = fit({ type: 'Ebene', center: [3, 0, 0], normal: [0, 0, 1] });
    const crossed = measurePair(side, near);
    expect(crossed.style).toBe('witness');
    expect(crossed.rule).toContain('closest');
    expect(computeDistance(side, near).distance).toBeCloseTo(3);
    expect(Math.abs(dot(crossed.plane!, sub(crossed.p2, crossed.p1)))).toBeLessThan(1e-6);
  });

  it('measures a parallel axis to a plane with witness lines, and a skew pair as a connector', () => {
    const pl = fit({ type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] });
    const axis = fit({ type: 'Zylinder', center: [2, 4, 11], normal: [1, 0, 0], direction: [1, 0, 0] });
    const hit = measurePair(pl, axis);
    expect(hit.pair).toBe('plane-axis');
    expect(hit.style).toBe('witness');
    expect(hit.rule).toBe('axis to plane');
    expect(computeDistance(pl, axis).distance).toBeCloseTo(11);

    const a = fit({ type: 'Linie', center: [0, 0, 0], normal: [1, 0, 0], direction: [1, 0, 0] });
    const b = fit({ type: 'Linie', center: [0, 5, 0], normal: [0, 0, 1], direction: [0, 0, 1] });
    const skew = measurePair(a, b);
    expect(skew.pair).toBe('axis-axis');
    expect(skew.style).toBe('connector');
    expect(computeDistance(a, b).distance).toBeCloseTo(5);

    const p = fit({ type: 'Punkt', center: [0, 4, 0], normal: [0, 0, 1] });
    const ap = measurePair(a, p);
    expect(ap.pair).toBe('axis-point');
    expect(ap.style).toBe('witness');
    expect(computeDistance(a, p).distance).toBeCloseTo(4);
  });
});

describe('2026.0.57 saved dimension view', () => {
  it('stores the camera and the planes, and writes them back onto the matching features', () => {
    expect(dimViewName(['Distance 1'], false)).toBe('Distance 1');
    expect(dimViewName(['Distance 1', 'Distance 2'], true)).toBe('Distance 1, Distance 2');
    const view: DimView = {
      id: 3, name: 'Distance 1', featureIds: [7],
      camera: { position: [1, 2, 3], target: [0, 0, 0], near: 0.1, far: 100, up: [0, 0, 1] },
      planes: planesForView([{ id: 7, plane: [0, 0, 1] }, { id: 8, plane: null }]),
    };
    expect(view.planes['7']).toEqual([0, 0, 1]);
    expect(view.planes['8']).toBeUndefined();
    const feature = { id: 7, dim: { plane: [1, 0, 0] as Vec3 } };
    const other = { id: 9, dim: { plane: [0, 1, 0] as Vec3 } };
    expect(applyDimView(view, [feature, other])).toEqual([7]);
    expect(feature.dim.plane).toEqual([0, 0, 1]);
    expect(other.dim.plane).toEqual([0, 1, 0]);
    expect(viewsForFeature([view], 7)).toHaveLength(1);
    expect(viewsForFeature([view], 9)).toHaveLength(0);
    const report = buildReport(1, [], [], 'part', new Date('2026-11-04T00:00:00Z'), {}, { views: [{ name: 'Distance 1', features: 'Distance 1' }] });
    expect(report.views).toEqual([{ name: 'Distance 1', features: 'Distance 1' }]);
    expect(reportHTML(report)).toContain('Dimension views');
    expect(reportCSV(report)).toContain('Distance 1');
  });
});

describe('2026.0.57 angle quadrant', () => {
  const u: Vec3 = [1, 0, 0];
  const v: Vec3 = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0];

  it('picks acute inside the small wedge, 180−x in the adjacent wedge, and 360−x with Alt', () => {
    expect(angleVariantFromCursor(u, v, [1, 0.05, 0], false)).toBe('acute');
    expect(angleVariantFromCursor(u, v, [0, 1, 0], false)).toBe('supplement');
    expect(angleVariantFromCursor(u, v, [-1, -0.2, 0], false)).toBe('acute');
    expect(angleVariantFromCursor(u, v, [0, -1, 0], false)).toBe('supplement');
    expect(angleVariantFromCursor(u, v, [1, 0.05, 0], true)).toBe('explement');
    expect(angleVariantFromCursor(u, v, [0, 1, 0], true)).toBe('explement');
  });
});

describe('2026.0.57 phone dialog handle', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

  it('is a 12×44 mark inside a 44×88 target on the right edge, clear of the bottom', () => {
    expect(css).toMatch(/#dialog-edge \{ display:flex;[^}]*width:44px; height:88px/);
    expect(css).toMatch(/#dialog-edge i \{[^}]*width:12px; height:44px/);
    expect(css).toContain('safe-area-inset-right');
    expect(css).toMatch(/#dialog-edge \{[^}]*top:50%/);
    expect(css).not.toMatch(/#dialog-edge \{[^}]*bottom:/);
    expect(css).toContain('translateX(105%)');
  });
});

describe('2026.0.57 dimension line stays thin', () => {
  it('fades toward a grazing view and the connector carries no witness length', () => {
    const n: Vec3 = [0, 1, 0];
    const g = buildDimGeometry([0, 0, 0], [10, 0, 4], [10, 0, 4], 10.77, n, 8, 0.4, 0.3, 0.4, 'connector');
    expect(norm(sub(g.d2, g.d1))).toBeGreaterThan(1);
    expect(len(sub(g.w1[1], g.w1[0]))).toBe(0);
    expect(Math.abs(dot(sub(g.label, g.d1), n))).toBeLessThan(1e-6);
  });
});
