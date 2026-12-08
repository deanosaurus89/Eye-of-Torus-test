import { describe, expect, it, beforeAll } from 'vitest';
import fs from 'node:fs';
import * as C from '../src/cad/occcore';
import { bufferArea } from '../src/core/facetrim';
import { nominalSurface } from '../src/core/cadjoin';
import type { SurfTrim } from '../src/core/facetrim';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

function fitOf(g: NonNullable<ReturnType<typeof C.faceAnalytic>>): FitResult {
  const base = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8, center: g.origin, normal: g.normal };
  if (g.type === 'Ebene') return { ...base, type: 'Ebene' };
  if (g.type === 'Zylinder') return { ...base, type: 'Zylinder', radius: g.radius, length: Math.abs((g.t1 ?? 1) - (g.t0 ?? 0)) || 1 };
  if (g.type === 'Kegel') {
    const t0 = g.t0 ?? 0, t1 = g.t1 ?? 0, mid = (t0 + t1) / 2;
    const radius = g.radius ?? Math.abs(mid) * Math.tan(g.halfAngle ?? 0);
    const n = g.normal;
    const center: Vec3 = g.apex ? [g.apex[0] + n[0] * mid, g.apex[1] + n[1] * mid, g.apex[2] + n[2] * mid] : g.origin;
    return { ...base, type: 'Kegel', center, radius, halfAngle: g.halfAngle, apex: g.apex, length: Math.abs(t1 - t0) || 1 };
  }
  if (g.type === 'Torus') return { ...base, type: 'Torus', radius: g.radius, minorRadius: g.minor };
  return { ...base, type: 'Kugel', radius: g.radius };
}

/** Wire area over the B-rep face area. 1 means the sampled loops fill the face once. */
function wireRatio(oc: any, face: any): { type: string; ratio: number; wire: number; face: number } {
  const geom = C.faceAnalytic(oc, face);
  const b = C.faceBoundary(oc, face);
  const loops = b.loops.length ? b.loops : (geom?.loops ?? []);
  const brep = Math.abs(C.area(oc, face));
  if (!geom || !loops.length || !(brep > 1e-6)) return { type: geom?.type ?? '?', ratio: 0, wire: 0, face: brep };
  const trim: SurfTrim | undefined = b.uv.some((L) => L.some((q) => Number.isFinite(q[0])))
    ? { uv: b.uv, uPeriod: b.uPeriod, vPeriod: b.vPeriod, domain: b.domain ?? undefined }
    : undefined;
  const draw = nominalSurface(fitOf(geom), loops, trim);
  const wire = draw ? bufferArea(draw.tri) : 0;
  return { type: geom.type, ratio: wire / brep, wire, face: brep };
}

function reversedEdges(oc: any, face: any): number {
  let n = 0;
  const wires = new oc.TopExp_Explorer_2(face, oc.TopAbs_ShapeEnum.TopAbs_WIRE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; wires.More(); wires.Next()) {
    const w = oc.TopoDS.Wire_1(wires.Current());
    let ex: any;
    try { ex = new oc.BRepTools_WireExplorer_3(w, face); } catch { ex = new oc.BRepTools_WireExplorer_2(w); }
    for (; ex.More(); ex.Next()) {
      const ori = ex.Orientation?.() ?? ex.Current().Orientation_1?.();
      if (ori === oc.TopAbs_Orientation.TopAbs_REVERSED) n++;
    }
    ex.delete?.();
  }
  wires.delete();
  return n;
}

describe('2026.0.90 wire orientation', () => {
  let oc: any;
  beforeAll(async () => { oc = await (await import('opencascade.js/dist/node.js' as any)).default(); }, 120000);

  function pnt(x: number, y: number, z = 0) { return new oc.gp_Pnt_3(x, y, z); }

  /** Plane with an inner loop, built by OpenCascade. The cylinder test carries the reversed edges. */
  function holedPlate(): any {
    const P = (x: number, y: number) => pnt(x, y, 0);
    const outer = new oc.BRepBuilderAPI_MakePolygon_4(P(0, 0), P(20, 0), P(20, 20), P(0, 20), true);
    const hole = new oc.BRepBuilderAPI_MakePolygon_4(P(12, 6), P(6, 6), P(6, 12), P(12, 12), true);
    const mk = new oc.BRepBuilderAPI_MakeFace_15(outer.Wire(), true);
    mk.Add(hole.Wire());
    if (!mk.IsDone()) throw new Error('holed plate');
    return mk.Face();
  }

  it('matches the face area when the wire contains reversed edges, including a hole', () => {
    const face = holedPlate();
    expect(C.faceLoops(oc, face).length).toBe(2);
    const r = wireRatio(oc, face);
    expect(r.type).toBe('Ebene');
    expect(r.ratio).toBeGreaterThan(0.98);
    expect(r.ratio).toBeLessThan(1.02);
    expect(r.face).toBeCloseTo(400 - 36, 0);
  });

  function ratioOf(face: any): number {
    const b = C.faceBoundary(oc, face);
    const geom = C.faceAnalytic(oc, face);
    const brep = Math.abs(C.area(oc, face));
    if (!geom || !b.loops.length || !(brep > 0)) return 0;
    const trim: SurfTrim = { uv: b.uv, uPeriod: b.uPeriod, vPeriod: b.vPeriod, domain: b.domain ?? undefined };
    const draw = nominalSurface(fitOf(geom), b.loops, trim);
    return draw ? bufferArea(draw.tri) / brep : 0;
  }

  it('trims a thin ring, a partial cylinder, a partial cone and a partial torus to the face', () => {
    const ax = new oc.gp_Ax2_3(new oc.gp_Pnt_3(0, 0, 0), new oc.gp_Dir_4(0, 0, 1));
    const wire = (r: number) => new oc.BRepBuilderAPI_MakeWire_2(new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(ax, r)).Edge()).Wire();
    const plate = new oc.BRepBuilderAPI_MakeFace_15(wire(10), true);
    const hole = wire(9.95);
    hole.Reverse();
    plate.Add(hole);
    expect(plate.IsDone()).toBe(true);
    const ring = plate.Face();
    const ringArea = Math.abs(C.area(oc, ring));
    expect(Math.PI * 9.95 * 9.95 / (Math.PI * 100)).toBeGreaterThan(0.99);
    const ringRatio = ratioOf(ring);
    console.log(`trim ring ratio ${ringRatio.toFixed(4)} area ${ringArea.toFixed(3)}`);
    expect(Math.abs(ringRatio - 1)).toBeLessThan(0.01);
    expect(ringArea).toBeGreaterThan(0);

    const part = (shape: any, type: string) => {
      const faces = C.faces(oc, shape).map((f) => ({ f, g: C.faceAnalytic(oc, f) })).filter((x) => x.g?.type === type);
      const wall = faces.sort((a, b) => Math.abs(C.area(oc, b.f)) - Math.abs(C.area(oc, a.f)))[0];
      const ratio = ratioOf(wall.f);
      const brep = Math.abs(C.area(oc, wall.f));
      console.log(`trim ${type} ratio ${ratio.toFixed(4)} area ${brep.toFixed(2)}`);
      expect(Math.abs(ratio - 1), `trim ${type} ratio ${ratio.toFixed(4)} area ${brep.toFixed(2)}`).toBeLessThan(0.01);
    };
    part(new oc.BRepPrimAPI_MakeCylinder_2(10, 20, 0.3 * Math.PI * 2).Shape(), 'Zylinder');
    part(new oc.BRepPrimAPI_MakeCone_2(12, 4, 20, 0.3 * Math.PI * 2).Shape(), 'Kegel');
    part(new oc.BRepPrimAPI_MakeTorus_2(20, 4, 0.3 * Math.PI * 2).Shape(), 'Torus');
  });

  it('matches a trimmed cylinder face, and reports wire area on the public shapes', () => {
    const cyl = new oc.BRepPrimAPI_MakeCylinder_2(10, 20, Math.PI).Shape();
    const wall = C.faces(oc, cyl).map((f) => ({ f, a: Math.abs(C.area(oc, f)) })).sort((p, q) => q.a - p.a)[0].f;
    expect(reversedEdges(oc, wall)).toBeGreaterThan(0);
    const wallR = wireRatio(oc, wall);
    expect(wallR.type).toBe('Zylinder');
    expect(wallR.ratio).toBeGreaterThan(0.98);
    expect(wallR.ratio).toBeLessThan(1.02);

    const shapes: { name: string; shape: any }[] = [
      { name: 'half-cylinder', shape: cyl },
      { name: 'full-cylinder', shape: new oc.BRepPrimAPI_MakeCylinder_1(10, 20).Shape() },
      { name: 'torus', shape: new oc.BRepPrimAPI_MakeTorus_1(20, 4).Shape() },
      { name: 'mini.stp', shape: C.readCAD(oc, fs.readFileSync(new URL('./fixtures/step/mini.stp', import.meta.url)), 'mini.stp') },
      { name: 'mini-round.stp', shape: C.readCAD(oc, fs.readFileSync(new URL('./fixtures/step/mini-round.stp', import.meta.url)), 'mini-round.stp') },
    ];
    for (const src of shapes) {
      const all = C.faces(oc, src.shape).map((f) => wireRatio(oc, f)).filter((r) => r.face > 1e-4 && r.type !== '?');
      const closed = all.filter((r) => r.wire === 0);
      const rows = all.filter((r) => r.wire > 0);
      const by = new Map<string, number[]>();
      for (const r of rows) {
        const a = by.get(r.type) ?? [];
        a.push(r.ratio);
        by.set(r.type, a);
      }
      const line = [...by.entries()].map(([t, rs]) => {
        const under = rs.filter((x) => x < 0.98).length;
        const over = rs.filter((x) => x > 1.02).length;
        const lo = Math.min(...rs), hi = Math.max(...rs);
        const bad = rows.filter((r) => r.type === t && !Number.isFinite(r.ratio)).map((r) => `wire=${r.wire} face=${r.face}`);
        return `${t} n=${rs.length} under=${under} over=${over} ${Number.isFinite(lo) ? lo.toFixed(3) : 'na'}–${Number.isFinite(hi) ? hi.toFixed(3) : 'na'}${bad.length ? ' ' + bad.join(',') : ''}`;
      }).join('; ');
      console.log(`wire/face ${src.name}: ${line}${closed.length ? `; closed (no boundary) ${closed.map((r) => r.type).join(',')}` : ''}`);
      if (src.name === 'mini-round.stp' || src.name === 'torus') {
        for (const f of C.loadDisplayFaces(oc, src.shape).faces) {
          if (f.type !== 'Kegel' && f.type !== 'Torus') continue;
          console.log(src.name, f.type, JSON.stringify({
            radius: f.geom?.radius, half: f.geom?.halfAngle, minor: f.geom?.minor,
            apex: f.geom?.apex, t0: f.geom?.t0, t1: f.geom?.t1, origin: f.geom?.origin, normal: f.geom?.normal,
            loops: (f.geom?.loops ?? []).map((L) => L.length), edges: f.geom?.edges?.length,
          }));
        }
      }
      const over = rows.filter((r) => r.ratio > 1.02);
      expect(over, src.name + ' overdraw ' + over.map((r) => r.type + ' ' + r.ratio.toFixed(2)).join(', ')).toEqual([]);
    }
  });
});
