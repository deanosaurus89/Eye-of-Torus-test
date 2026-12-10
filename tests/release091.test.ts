import { describe, expect, it } from 'vitest';
import { clearNominalIndex, facesNear, nominalAtPointer, nominalFromCad, nominalGridBuilds, refitMeasuredCurve, type NominalFaceRef } from '../src/core/cadnominal';
import { nominalPayloads } from '../src/nominalbus';
import { cloneTyped, gatherCadTarget, sampleTriangles } from '../src/core/cadtarget';
import { fitOnAssignedPlane } from '../src/core/aux';
import { reextract } from '../src/core/reextract';
import { eye, icpPointToPlaneRaw } from '../src/core/align';
import { strideIndices } from '../src/core/subsample';
import { dot, sub, unit, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
function plane(normal: Vec3, center: Vec3 = [0, 0, 0]): FitResult {
  return { type: 'Ebene', center, normal: unit(normal), ...Z };
}
function onPlane(height: number): boolean {
  return Math.abs(height) < 1e-4;
}

describe('2026.0.91 auxiliary plane', () => {
  const tilt = plane([0, 3, 4], [0, 0, 2]);
  const circle: Vec3[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    circle.push([10 * Math.cos(a), 10 * Math.sin(a), 0]);
  }
  const slot: Vec3[] = [[-8, -3, 0], [8, -3, 0], [8, 3, 0], [-8, 3, 0], [-6, 0, 0], [6, 0, 0], [0, -2, 0], [0, 2, 0]];
  const line: Vec3[] = [[0, 0, 0], [10, 0, 1], [20, 0, -1], [30, 0, 0.5]];

  it('fits a circle in the selected plane', () => {
    const fit = fitOnAssignedPlane('Kreis', circle, tilt);
    expect(Math.abs(dot(unit(fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a slot in the selected plane', () => {
    const fit = fitOnAssignedPlane('Langloch', slot, tilt);
    expect(Math.abs(dot(unit(fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a line in the selected plane', () => {
    const fit = fitOnAssignedPlane('Linie', line, tilt);
    expect(Math.abs(dot(unit(fit.normal), unit(sub(line[line.length - 1], line[0]))))).toBeGreaterThan(0.9);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a polyline in the selected plane', () => {
    const nominal: FitResult = { type: 'Linienzug', center: [15, 0, 0], normal: [1, 0, 0], pts: line, ...Z };
    const fit = refitMeasuredCurve(nominal, line, tilt);
    expect(fit.type).toBe('Linienzug');
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('re-extracts a circle onto the auxiliary plane', () => {
    const n = 24;
    const pos = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos[3 * i] = 6 * Math.cos(a);
      pos[3 * i + 1] = 6 * Math.sin(a);
      pos[3 * i + 2] = 0;
    }
    const fit0: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 6, ...Z };
    const got = reextract(fit0, pos, null, new Uint32Array(0), { maxDist: 8, sigma: 0, sigmaOn: false, maxAngleDeg: 90, angleOn: false, margin: 0, iterations: 1, fill: false, pointBound: false, frozen: null, frozenIdx: null }, [[0, 6, 0]], null, tilt);
    expect(Math.abs(dot(unit(got.fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(got.fit.center, tilt.center), tilt.normal))).toBe(true);
  });
});

describe('2026.0.91 CAD nominal on a large model', () => {
  it('finds the nearby face without scanning every face', () => {
    const faces: NominalFaceRef[] = [];
    for (let i = 0; i < 3500; i++) {
      const x = i * 4;
      faces.push({
        id: i,
        geom: {
          type: 'Ebene', origin: [x, 0, 0], normal: [0, 0, 1], edges: [
            { kind: 'line', mid: [x, 0, 0], a: [x, -1, 0], b: [x, 1, 0], length: 2 },
            { kind: 'circle', center: [x, 3, 0], normal: [0, 0, 1], radius: 1.2, mid: [x, 3, 0], length: 7 },
          ],
        },
      });
    }
    const point: Vec3 = [40, 3, 0];
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) nominalFromCad(faces[k].geom!, point, 'auto', 4);
    const sample = performance.now() - t0;
    const naive = sample / 20 * 3500;
    const t1 = performance.now();
    const hit = nominalAtPointer(faces, 10, point, 'auto', 4);
    const indexed = performance.now() - t1;
    const near = facesNear(faces, 10, point, 4);
    console.log(`cad nominal 3500 faces on a 14 m row: naive ~${naive.toFixed(0)} ms, indexed ${indexed.toFixed(1)} ms, near ${near.length}`);
    expect(hit?.id).toBe(10);
    expect(hit?.pick.fit.type).toBe('Kreis');
    expect(near.length).toBeLessThan(40);
    expect(indexed).toBeLessThan(Math.max(30, naive / 5));
  });

  it('keeps a 140 mm part’s search on the picked face, not the whole model', () => {
    const faces: NominalFaceRef[] = [];
    const span = 140;
    for (let i = 0; i < 3700; i++) {
      const x = (i % 62) * (span / 62);
      const y = Math.floor(i / 62) * (span / 60);
      faces.push({
        id: i,
        geom: {
          type: 'Ebene', origin: [x, y, 0], normal: [0, 0, 1], edges: [
            { kind: 'line', mid: [x, y, 0], a: [x - 1, y, 0], b: [x + 1, y, 0], length: 2 },
            { kind: 'circle', center: [x, y + 1, 0], normal: [0, 0, 1], radius: 0.8, mid: [x, y + 1, 0], length: 5 },
          ],
        },
      });
    }
    const id = 100;
    const origin = faces[id].geom!.origin;
    const t0 = performance.now();
    const near = facesNear(faces, id, origin, 3);
    const hit = nominalAtPointer(faces, id, [origin[0], origin[1] + 1, 0], 'auto', 3);
    const ms = performance.now() - t0;
    console.log(`cad nominal 3700 faces in 140 mm: ${ms.toFixed(1)} ms, near ${near.length}`);
    expect(near.length).toBeLessThan(400);
    expect(near.length).toBeLessThan(faces.length / 5);
    expect(hit?.id).toBe(id);
    expect(ms).toBeLessThan(200);
  });

  it('keeps a long cylinder click local when thousands of edges sit in the neighbourhood', async () => {
    clearNominalIndex();
    const R = 40, H = 140;
    const nu = 700, nv = 320;
    const click: Vec3 = [R, 0, H / 2];
    const edges: { kind: 'line'; a: Vec3; b: Vec3; mid: Vec3; length: number }[] = [];
    let neighbourhood = 0;
    for (let v = 0; v < nv; v++) {
      const z0 = (v / nv) * H, z1 = ((v + 1) / nv) * H;
      for (let u = 0; u < nu; u++) {
        const a0 = (u / nu) * Math.PI * 2, a1 = ((u + 1) / nu) * Math.PI * 2;
        const a: Vec3 = [R * Math.cos(a0), R * Math.sin(a0), z0];
        const b: Vec3 = [R * Math.cos(a1), R * Math.sin(a1), z1];
        const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (z0 + z1) / 2];
        const d = Math.hypot(mid[0] - click[0], mid[1] - click[1], mid[2] - click[2]);
        // Leave the pointer on the face, not on an edge, and still fill the 12 mm neighbourhood.
        if (d < 4.5) continue;
        if (d <= 12) neighbourhood++;
        edges.push({ kind: 'line', a, b, mid, length: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) });
      }
    }
    const far: typeof edges = [];
    for (let k = 0; k < 40000; k++) {
      const z = (k % 200) * (H / 200);
      const a0 = (k / 40000) * Math.PI * 2;
      const a: Vec3 = [200 + R * Math.cos(a0), R * Math.sin(a0), z];
      const b: Vec3 = [a[0] + 0.4, a[1], a[2] + 0.4];
      far.push({ kind: 'line', a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], length: 0.6 });
    }
    const faces: NominalFaceRef[] = [
      { id: 3172, geom: { type: 'Zylinder', origin: [0, 0, H / 2], normal: [0, 0, 1], radius: R, t0: 0, t1: H, edges } },
      { id: 3173, geom: { type: 'Zylinder', origin: [200, 0, H / 2], normal: [0, 0, 1], radius: R, t0: 0, t1: H, edges: far } },
    ];
    for (let i = 0; i < 3700; i++) {
      const x = (i % 62) * (140 / 62) - 70;
      const y = Math.floor(i / 62) * (140 / 60) - 70;
      faces.push({
        id: i,
        geom: { type: 'Ebene', origin: [x, y, 0], normal: [0, 0, 1], edges: [{ kind: 'line', a: [x, y, 0], b: [x + 1, y, 0], mid: [x + 0.5, y, 0], length: 1 }] },
      });
    }
    expect(neighbourhood).toBeGreaterThan(2000);
    const wholeT = performance.now();
    structuredClone(faces[0]);
    const whole = performance.now() - wholeT;
    expect(whole).toBeGreaterThan(200);
    let longest = 0;
    for (const part of nominalPayloads(faces)) {
      const t = performance.now();
      structuredClone(part);
      longest = Math.max(longest, performance.now() - t);
      await new Promise((r) => setTimeout(r, 0));
    }
    const built = nominalGridBuilds();
    const t0 = performance.now();
    const first = nominalAtPointer(faces, 3172, click, 'auto', 3);
    const cold = performance.now() - t0;
    const t1 = performance.now();
    const hit = nominalAtPointer(faces, 3172, click, 'auto', 3);
    const warm = performance.now() - t1;
    const builds = nominalGridBuilds() - built;
    console.log(`cylinder neighbourhood ${neighbourhood} edges, one-face clone ${whole.toFixed(0)} ms, payloads longest ${longest.toFixed(1)} ms, cold ${cold.toFixed(0)} ms, warm ${warm.toFixed(1)} ms, grid builds ${builds}`);
    expect(first?.pick.fit.type).toBe('Zylinder');
    expect(hit?.pick.fit.type).toBe('Zylinder');
    expect(builds).toBe(1);
    expect(longest).toBeLessThan(200);
    expect(cold).toBeLessThan(1000);
    expect(warm).toBeLessThan(200);
    clearNominalIndex();
  }, 60000);
});

describe('2026.0.91b best fit', () => {
  it('from an already correct pose stays near identity', async () => {
    const n = 24000;
    const xyz = new Float32Array(n * 3);
    const nx = 200;
    const tgt: { p: Vec3; n: Vec3 }[] = [];
    for (let i = 0; i < n; i++) {
      const ang = ((i % nx) / nx) * Math.PI * 2;
      const z = (Math.floor(i / nx) / Math.ceil(n / nx)) * 80;
      xyz[3 * i] = 40 * Math.cos(ang);
      xyz[3 * i + 1] = 40 * Math.sin(ang);
      xyz[3 * i + 2] = z;
      if (i % 12 === 0) tgt.push({ p: [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]], n: [Math.cos(ang), Math.sin(ang), 0] });
    }
    const r = await icpPointToPlaneRaw(xyz, strideIndices(xyz, 10), eye(), tgt, { maxDist: 1.5, iters: 4 }, () => false);
    const shift = Math.hypot(r.matrix[12], r.matrix[13], r.matrix[14]);
    const pose = eye();
    pose[12] = 0.4;
    const moved = new Float32Array(xyz.length);
    const movedTgt = tgt.map((q) => ({ p: [q.p[0] + 0.4, q.p[1], q.p[2]] as Vec3, n: q.n }));
    for (let i = 0; i < xyz.length; i += 3) { moved[i] = xyz[i] + 0.4; moved[i + 1] = xyz[i + 1]; moved[i + 2] = xyz[i + 2]; }
    const again = await icpPointToPlaneRaw(moved, strideIndices(moved, 10), eye(), movedTgt, { maxDist: 1.5, iters: 4 }, () => false);
    const twice = await icpPointToPlaneRaw(moved, strideIndices(moved, 10), pose, movedTgt, { maxDist: 1.5, iters: 4 }, () => false);
    console.log(`already aligned: shift ${shift.toFixed(4)} mm, rms ${r.rms.toFixed(4)}; kept pose rms ${again.rms.toFixed(4)}; pose applied again shift ${twice.matrix[12].toFixed(4)} mm`);
    expect(shift).toBeLessThan(0.05);
    expect(r.rms).toBeLessThan(0.05);
    expect(Math.hypot(again.matrix[12], again.matrix[13], again.matrix[14])).toBeLessThan(0.05);
    expect(again.rms).toBeLessThanOrEqual(0.05);
    // The cloud is already in the pre-alignment. Passing that pose in again is a second move.
    expect(Math.abs(twice.matrix[12])).toBeGreaterThan(0.15);
  });

  it('takes a tenth of the points, not a voxel handful', () => {
    const n = 3_018_468;
    const pos = new Float32Array(n * 3);
    const ids = strideIndices(pos, 10)!;
    expect(ids.length).toBe(Math.round(n * 0.1));
  });

  /** Cylinder scan, 0.2 mm outside a CAD of several thousand face samples. Already pre-aligned. */
  function cylinderScan(n: number, radius: number, height: number): Float32Array {
    const xyz = new Float32Array(n * 3);
    const nx = Math.max(16, Math.round(Math.sqrt(n * 2 * Math.PI * radius / height)));
    const nz = Math.ceil(n / nx);
    for (let i = 0; i < n; i++) {
      const ang = ((i % nx) / nx) * Math.PI * 2;
      const z = (Math.floor(i / nx) / nz) * height;
      xyz[3 * i] = radius * Math.cos(ang) + 0.15;
      xyz[3 * i + 1] = radius * Math.sin(ang) - 0.08;
      xyz[3 * i + 2] = z + 0.05;
    }
    return xyz;
  }
  function cadFaces(samples: number, radius: number, height: number) {
    const out: { p: Vec3; n: Vec3 }[] = [];
    const nx = Math.max(8, Math.round(Math.sqrt(samples)));
    const nz = Math.ceil(samples / nx);
    for (let i = 0; i < samples; i++) {
      const ang = ((i % nx) / nx) * Math.PI * 2;
      const z = (Math.floor(i / nx) / nz) * height;
      out.push({ p: [radius * Math.cos(ang), radius * Math.sin(ang), z], n: [Math.cos(ang), Math.sin(ang), 0] });
    }
    return out;
  }

  it('fits a 3M-point curved scan at 10 % and at 100 %', async () => {
    const n = 3_000_000;
    const src = cylinderScan(n, 40, 80);
    const tgt = cadFaces(4000, 40, 80);
    const ten = strideIndices(src, 10)!;
    expect(ten.length).toBe(Math.round(n * 0.1));
    const t0 = performance.now();
    const a = await icpPointToPlaneRaw(src, ten, eye(), tgt, { maxDist: 1.5, iters: 6 }, () => false);
    const ms10 = performance.now() - t0;
    const t1 = performance.now();
    const b = await icpPointToPlaneRaw(src, null, eye(), tgt, { maxDist: 1.5, iters: 6 }, () => false);
    const ms100 = performance.now() - t1;
    console.log(`curved best fit 3M / 4000 faces: 10% ${ten.length} pts ${ms10.toFixed(0)} ms rms ${a.rms.toFixed(4)}; 100% ${ms100.toFixed(0)} ms rms ${b.rms.toFixed(4)}`);
    expect(a.rms).toBeLessThan(0.05);
    expect(b.rms).toBeLessThan(0.05);
    expect(ms10).toBeLessThan(3000);
    expect(ms100).toBeLessThan(20000);
  }, 40000);

  it('copies a dense cylinder tessellation in short slices and samples it off that copy', async () => {
    const nu = 800, nv = 500, R = 40, H = 140;
    const tris = nu * nv * 2;
    const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
    const ix = new Uint32Array(tris * 3);
    const vid = (u: number, v: number) => v * (nu + 1) + u;
    for (let v = 0; v <= nv; v++) {
      const z = (v / nv) * H;
      for (let u = 0; u <= nu; u++) {
        const a = (u / nu) * Math.PI * 2;
        const o = 3 * vid(u, v);
        pos[o] = R * Math.cos(a); pos[o + 1] = R * Math.sin(a); pos[o + 2] = z;
      }
    }
    let w = 0;
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const a = vid(u, v), b = vid(u + 1, v), c = vid(u, v + 1), d = vid(u + 1, v + 1);
      ix[w++] = a; ix[w++] = b; ix[w++] = d;
      ix[w++] = a; ix[w++] = d; ix[w++] = c;
    }
    const copiedI = await cloneTyped(ix, () => false);
    const copiedP = await cloneTyped(pos, () => false);
    const copied = { longest: Math.max(copiedI.longest, copiedP.longest), copy: copiedI.copy };
    const out = new Float32Array((12000 + 8) * 6);
    const step = Math.max(1, Math.floor(tris / 12000));
    const t0 = performance.now();
    const at = sampleTriangles(pos, copied.copy, step, out, 0, () => false);
    const sampleMs = performance.now() - t0;
    console.log(`cad target main-thread longest ${copied.longest.toFixed(1)} ms; worker sample ${sampleMs.toFixed(0)} ms, ${tris} tris, ${at / 6} points`);
    expect(copied.longest).toBeLessThan(200);
    expect(at / 6).toBeGreaterThan(1000);
    expect(at / 6).toBeLessThanOrEqual(12008);
  }, 30000);

  it('gathers every CAD face in one pass and samples the same points', () => {
    const faces: { p: Float32Array; ix: Uint32Array }[] = [];
    for (let i = 0; i < 3702; i++) {
      const z = i * 0.01;
      faces.push({
        p: new Float32Array([0, 0, z, 1, 0, z, 0, 1, z, 1, 1, z]),
        ix: new Uint32Array([0, 1, 2, 0, 2, 3]),
      });
    }
    const t0 = performance.now();
    const mesh = gatherCadTarget(faces);
    const gatherMs = performance.now() - t0;
    expect(mesh).toBeTruthy();
    const step = Math.max(1, Math.floor(mesh!.tris / 12000));
    const bulk = new Float32Array(20000 * 6);
    let at = 0;
    const t1 = performance.now();
    for (let s = 0; s + 3 < mesh!.spans.length; s += 4) {
      const p0 = mesh!.spans[s], pn = mesh!.spans[s + 1], i0 = mesh!.spans[s + 2], ni = mesh!.spans[s + 3];
      at = sampleTriangles(mesh!.positions.subarray(p0, p0 + pn), mesh!.indices.subarray(i0, i0 + ni), step, bulk, at, () => false);
    }
    const sampleMs = performance.now() - t1;
    const each = new Float32Array(20000 * 6);
    let at2 = 0;
    for (const f of faces) at2 = sampleTriangles(f.p, f.ix, step, each, at2, () => false);
    expect(at).toBe(at2);
    expect(Array.from(bulk.subarray(0, at))).toEqual(Array.from(each.subarray(0, at2)));
    console.log(`[perf] bestfit target build ${(gatherMs + sampleMs).toFixed(0)} (gather ${gatherMs.toFixed(1)}, sample ${sampleMs.toFixed(1)}, ${faces.length} faces)`);
    expect(gatherMs + sampleMs).toBeLessThan(500);
  });
});
