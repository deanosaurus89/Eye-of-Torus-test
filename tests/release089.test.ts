import { describe, expect, it, beforeAll } from 'vitest';
import fs from 'node:fs';
import * as C from '../src/cad/occcore';
import { nominalReexParams } from '../src/core/cadnominal';
import { reextract } from '../src/core/reextract';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

describe('2026.0.89 nominal plane trim', () => {
  const nominal: FitResult = { type: 'Ebene', center: [10, 10, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
  const outer: Vec3[] = [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0]];
  const hole: Vec3[] = [[6, 6, 0], [12, 6, 0], [12, 12, 0], [6, 12, 0]];
  const xyz: number[] = [];
  const add = (x: number, y: number, z: number) => { xyz.push(x, y, z); return xyz.length / 3 - 1; };
  const inside = add(3, 3, 0.2);
  const nearEdge = add(1, 10, 0);
  const inHole = add(9, 9, 0);
  const pastEdge = add(21, 10, 0);
  const high = add(3, 3, 2.5);
  const pos = new Float32Array(xyz);

  it('keeps the hole and applies Margin inward, independent of the max distance', () => {
    const r = reextract(nominal, pos, null, new Uint32Array(0), {
      ...nominalReexParams(nominal, 2), faceLoops: [outer, hole], margin: 1.5, angleOn: false, sigmaOn: false,
    }, outer);
    const kept = Array.from(r.indices);
    expect(kept).toContain(inside);
    expect(kept).not.toContain(nearEdge);
    expect(kept).not.toContain(inHole);
    expect(kept).not.toContain(pastEdge);
    expect(kept).not.toContain(high);
  });
});

describe('2026.0.89 CAD face join', () => {
  let oc: any;
  beforeAll(async () => { oc = await (await import('opencascade.js/dist/node.js' as any)).default(); }, 120000);

  function rect(x0: number, y0: number, x1: number, y1: number, z = 0) {
    const P = (x: number, y: number) => new oc.gp_Pnt_3(x, y, z);
    const poly = new oc.BRepBuilderAPI_MakePolygon_4(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), true);
    const face = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true);
    if (!face.IsDone()) throw new Error('face');
    return face.Face();
  }

  it('merges a STEP plane that was split into sub-faces and drops the edge through it', () => {
    const a = rect(0, 0, 10, 10);
    const b = rect(10, 0, 20, 10);
    const bytes = C.writeCAD(oc, [a, b], 'step');
    const read = C.readCAD(oc, bytes, 'split-plane.stp');
    expect(C.faces(oc, read).length).toBe(2);
    const tSplit = performance.now();
    for (const f of C.faces(oc, read)) C.faceLoops(oc, f);
    const splitMs = performance.now() - tSplit;
    const healed = C.healCadShape(oc, read);
    expect(healed.facesBefore).toBe(2);
    expect(healed.facesAfter).toBe(1);
    expect(healed.splines).toBe(false);
    expect(healed.joinError).toBe('');
    console.log(`join faces ${healed.facesBefore} → ${healed.facesAfter} (UnifyEdges on, UnifyFaces on, AllowInternalEdges off, ConcatenateBSplines off)`);
    const tJoin = performance.now();
    const face = C.faces(oc, healed.shape)[0];
    const loops = C.faceLoops(oc, face);
    const joinMs = performance.now() - tJoin;
    expect(loops.length).toBe(1);
    const interior = loops[0].some((p) => p[0] > 0.5 && p[0] < 19.5 && p[1] > 0.5 && p[1] < 9.5);
    expect(interior).toBe(false);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of loops[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    expect(x1 - x0).toBeGreaterThan(19);
    expect(y1 - y0).toBeGreaterThan(9);
    const many = Array.from({ length: 40 }, (_, i) => rect(i * 10, 0, (i + 1) * 10, 10));
    const sheet = C.writeCAD(oc, many, 'step');
    const sheetRead = C.readCAD(oc, sheet, 'split-sheet.stp');
    const tMany = performance.now();
    for (const f of C.faces(oc, sheetRead)) C.faceLoops(oc, f);
    const manyMs = performance.now() - tMany;
    const tHeal = performance.now();
    const one = C.healCadShape(oc, sheetRead);
    const sheetHealMs = performance.now() - tHeal;
    const tLoop = performance.now();
    C.faceLoops(oc, C.faces(oc, one.shape)[0]);
    const loopMs = performance.now() - tLoop;
    expect(one.facesAfter).toBe(1);
    console.log(`auto nominal loops: 2 split faces ${splitMs.toFixed(1)} ms, 1 joined face ${joinMs.toFixed(1)} ms; 40 split faces ${manyMs.toFixed(1)} ms, after join ${loopMs.toFixed(1)} ms (join itself ${sheetHealMs.toFixed(1)} ms, ${one.facesBefore} → ${one.facesAfter})`);
    const loaded = C.loadDisplayFaces(oc, healed.shape);
    expect(loaded.faces.length).toBe(1);
    expect(loaded.faces[0].type).toBe('Ebene');
    console.log(`import stages on the split plane: tessellate ${loaded.ms.tessellate.toFixed(0)} ms, post ${loaded.ms.post.toFixed(0)} ms, faces ${healed.facesBefore} → ${healed.facesAfter}`);
    const raw = new Uint8Array(fs.readFileSync('tests/fixtures/step/mini.stp'));
    let t = performance.now();
    const mini = C.readCAD(oc, raw, 'mini.stp');
    const readMs = performance.now() - t;
    t = performance.now();
    const miniHeal = C.healCadShape(oc, mini);
    const healMs = performance.now() - t;
    t = performance.now();
    const miniLoad = C.loadDisplayFaces(oc, miniHeal.shape);
    const loadMs = performance.now() - t;
    console.log(`mini.stp stages (OpenCascade already started): read ${readMs.toFixed(0)} ms, join ${healMs.toFixed(0)} ms, tessellate ${miniLoad.ms.tessellate.toFixed(0)} ms, post ${miniLoad.ms.post.toFixed(0)} ms, faces ${miniHeal.facesBefore} → ${miniHeal.facesAfter}`);
    expect(miniLoad.faces.length).toBeGreaterThan(0);
  });

  it('keeps a hole after the face is joined', () => {
    const P = (x: number, y: number) => new oc.gp_Pnt_3(x, y, 0);
    const outer = new oc.BRepBuilderAPI_MakePolygon_4(P(0, 0), P(20, 0), P(20, 20), P(0, 20), true);
    const hole = new oc.BRepBuilderAPI_MakePolygon_4(P(12, 6), P(6, 6), P(6, 12), P(12, 12), true);
    const mk = new oc.BRepBuilderAPI_MakeFace_15(outer.Wire(), true);
    mk.Add(hole.Wire());
    expect(mk.IsDone()).toBe(true);
    const healed = C.healCadShape(oc, mk.Face());
    expect(healed.facesAfter).toBe(1);
    const loops = C.faceLoops(oc, C.faces(oc, healed.shape)[0]);
    expect(loops.length).toBe(2);
    const nominal: FitResult = { type: 'Ebene', center: [10, 10, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const xyz: number[] = [];
    const add = (x: number, y: number, z: number) => { xyz.push(x, y, z); return xyz.length / 3 - 1; };
    const inside = add(3, 3, 0.1);
    const inHole = add(9, 9, 0.1);
    const near = add(1, 10, 0.1);
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), {
      ...nominalReexParams(nominal, 2), faceLoops: loops, margin: 1.5, angleOn: false, sigmaOn: false,
    }, loops[0]);
    const kept = Array.from(r.indices);
    expect(kept).toContain(inside);
    expect(kept).not.toContain(inHole);
    expect(kept).not.toContain(near);
  });

  it('reports a failed unify and still merges the plane on the retry', () => {
    const bytes = C.writeCAD(oc, [rect(0, 0, 10, 10), rect(10, 0, 20, 10)], 'step');
    const read = C.readCAD(oc, bytes, 'split-plane-retry.stp');
    const healed = C.healCadShape(oc, read, (shape, concat) => {
      if (!concat) throw new Error('Courbes non jointives');
      return C.unifySameDomain(oc, shape, concat);
    });
    expect(healed.joinError).toContain('Courbes non jointives');
    expect(healed.joinError).toMatch(/Faces 2 → 1/);
    expect(healed.facesAfter).toBe(1);
    expect(healed.splines).toBe(true);
    const both = C.healCadShape(oc, read, () => { throw new Error('Courbes non jointives'); });
    expect(both.joinError).toContain('Courbes non jointives');
    expect(both.facesAfter).toBe(both.facesBefore);
    expect(both.splines).toBe(false);
  });
});
