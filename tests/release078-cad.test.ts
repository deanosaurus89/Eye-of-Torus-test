// 2026.0.78: a tiny STEP box imports, and the top face is an analytic plane trimmed to its boundary.
import { describe, expect, it, beforeAll } from 'vitest';
import fs from 'node:fs';
import * as C from '../src/cad/occcore';
import { facePatch } from '../src/core/facetrim';
import type { FitResult } from '../src/core/fit';

const FILE = 'tests/fixtures/step/mini.stp';
let oc: any;

beforeAll(async () => {
  oc = await (await import('opencascade.js/dist/node.js' as any)).default();
}, 120000);

function span(loop: number[][]) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of loop) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  return { mn, mx, size: mx.map((v, k) => v - mn[k]) };
}

describe('mini STEP nominal', () => {
  it('reads the box and trims the top plane to the face, not an open primitive', () => {
    expect(fs.existsSync(FILE)).toBe(true);
    expect(fs.statSync(FILE).size).toBeLessThan(80_000);
    const sh = C.readCAD(oc, fs.readFileSync(FILE), 'mini.stp');
    const loaded = C.loadDisplayFaces(oc, sh);
    const planes = loaded.faces.filter((f) => f.geom?.type === 'Ebene');
    expect(planes.length).toBeGreaterThanOrEqual(6);
    const top = planes.slice().sort((a, b) => b.center[2] - a.center[2])[0];
    const g = top.geom!;
    expect(Math.abs(g.normal[2])).toBeGreaterThan(0.99);
    expect(g.loops?.length).toBeGreaterThanOrEqual(1);
    const box = span(g.loops![0]);
    expect(box.size[0]).toBeGreaterThan(15);
    expect(box.size[0]).toBeLessThan(25);
    expect(box.size[1]).toBeGreaterThan(8);
    expect(box.size[1]).toBeLessThan(14);
    expect(box.size[2]).toBeLessThan(1);
    const fit = { type: 'Ebene', center: g.origin, normal: g.normal, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: g.loops![0].length } as FitResult;
    const patch = facePatch(fit, g.loops!);
    expect(patch).not.toBeNull();
    let outside = 0;
    for (let i = 0; i < patch!.tri.length; i += 3) {
      const x = patch!.tri[i], y = patch!.tri[i + 1], z = patch!.tri[i + 2];
      if (x < box.mn[0] - 1 || x > box.mx[0] + 1 || y < box.mn[1] - 1 || y > box.mx[1] + 1 || Math.abs(z - box.mn[2]) > 1.5) outside++;
    }
    expect(outside).toBe(0);
  });

  it('meshes a cylinder with a fine chord and smooth radial normals', () => {
    const cyl = new oc.BRepPrimAPI_MakeCylinder_1(8, 30).Shape();
    const loaded = C.loadDisplayFaces(oc, cyl);
    const wall = loaded.faces.find((f) => f.type === 'Zylinder')!;
    expect(loaded.defl.linear).toBeLessThanOrEqual(0.15);
    expect(loaded.defl.angular).toBeLessThanOrEqual(0.18);
    expect(loaded.defl.angular).toBeGreaterThanOrEqual(0.12);
    let worst = 0;
    const angs = new Set<number>();
    for (let i = 0; i < wall.tess.positions.length; i += 3) {
      const x = wall.tess.positions[i], y = wall.tess.positions[i + 1];
      const r = Math.hypot(x, y);
      if (Math.abs(r - 8) > 0.25) continue;
      worst = Math.max(worst, Math.abs(r - 8));
      angs.add(Math.round(Math.atan2(y, x) / 0.2));
      const nx = wall.tess.normals[i], ny = wall.tess.normals[i + 1];
      const radial = Math.hypot(nx, ny) || 1;
      expect(Math.abs((x * nx + y * ny) / (r * radial))).toBeGreaterThan(0.98);
    }
    expect(worst).toBeLessThanOrEqual(loaded.defl.linear + 0.02);
    expect(angs.size).toBeGreaterThan(24);
    const lengths = (wall.geom?.loops ?? []).map((L) => L.length);
    const longest = lengths.reduce((m, n) => Math.max(m, n), 0);
    expect(longest, 'loop lengths ' + lengths.join(',')).toBeGreaterThan(24);
  });

  it('reads analytic cylinder, cone, sphere and torus from B-Rep', () => {
    const cyl = new oc.BRepPrimAPI_MakeCylinder_1(8, 30).Shape();
    const wall = C.loadDisplayFaces(oc, cyl).faces.find((f) => f.type === 'Zylinder')!;
    expect(wall.geom?.radius).toBeCloseTo(8, 3);
    expect(wall.geom?.loops?.length).toBeGreaterThan(0);
    const cone = new oc.BRepPrimAPI_MakeCone_1(12, 4, 20).Shape();
    const mantle = C.loadDisplayFaces(oc, cone).faces.find((f) => f.type === 'Kegel')!;
    expect(mantle.geom?.halfAngle).toBeGreaterThan(0.05);
    const sph = new oc.BRepPrimAPI_MakeSphere_1(15).Shape();
    const ball = C.loadDisplayFaces(oc, sph).faces.find((f) => f.type === 'Kugel')!;
    expect(ball.geom?.radius).toBeCloseTo(15, 3);
    const tor = new oc.BRepPrimAPI_MakeTorus_1(20, 4).Shape();
    const ring = C.loadDisplayFaces(oc, tor).faces.find((f) => f.type === 'Torus')!;
    expect(ring.geom?.radius).toBeCloseTo(20, 2);
    expect(ring.geom?.minor).toBeCloseTo(4, 2);
  });
});
