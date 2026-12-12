import { describe, expect, it } from 'vitest';
import { eye, icpPointToPlaneRaw } from '../src/core/align';
import { strideIndices } from '../src/core/subsample';
import { buildCadBvh, writeBvhDistances } from '../src/core/cmapfast';
import { averageDistancesAt } from '../src/core/colormap';
import { clearNominalIndex, nominalAtPointer, type NominalFaceRef } from '../src/core/cadnominal';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { wiresForFace } from '../src/core/facetrim';
import { reextract } from '../src/core/reextract';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

const on = process.env.BENCH3 === '1';

function buildPartScan(n: number): Float32Array {
  // 140 x 140 x 80 mm box-and-cylinder-like scan with slight misalignment
  const xyz = new Float32Array(n * 3);
  const side = Math.ceil(Math.sqrt(n));
  const ang = 0.015;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let i = 0; i < n; i++) {
    const u = (i % side) / side;
    const v = Math.floor(i / side) / side;
    const x0 = u * 140 - 70;
    const y0 = v * 140 - 70;
    const z0 = 20 * Math.sin(u * Math.PI) * Math.cos(v * Math.PI);
    xyz[3 * i] = ca * x0 - sa * y0 + 0.35;
    xyz[3 * i + 1] = sa * x0 + ca * y0 - 0.25;
    xyz[3 * i + 2] = z0 + 0.18;
  }
  return xyz;
}

function buildPartCadTargets(n: number): { p: Vec3; n: Vec3 }[] {
  const out: { p: Vec3; n: Vec3 }[] = [];
  const side = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const u = (i % side) / side;
    const v = Math.floor(i / side) / side;
    const x = u * 140 - 70;
    const y = v * 140 - 70;
    const z = 20 * Math.sin(u * Math.PI) * Math.cos(v * Math.PI);
    const dzdx = (20 * Math.PI / 140) * Math.cos(u * Math.PI) * Math.cos(v * Math.PI);
    const dzdy = (-20 * Math.PI / 140) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    const ln = Math.hypot(-dzdx, -dzdy, 1);
    out.push({ p: [x, y, z], n: [-dzdx / ln, -dzdy / ln, 1 / ln] });
  }
  return out;
}

describe.skipIf(!on)('3-pillar performance benchmarks', () => {
  it('Pillar 1: Best-Fit ICP at realistic maxDist (15 mm / 25 mm) on 3M scan', async () => {
    const scan = buildPartScan(3_000_000);
    const tgt = buildPartCadTargets(12_000);
    const idx10 = strideIndices(scan, 10)!;

    const t1 = performance.now();
    const r1 = await icpPointToPlaneRaw(scan, idx10, eye(), tgt, { maxDist: 15, iters: 8 }, () => false);
    const ms1 = performance.now() - t1;

    const t2 = performance.now();
    const r2 = await icpPointToPlaneRaw(scan, idx10, eye(), tgt, { maxDist: 25, iters: 8 }, () => false);
    const ms2 = performance.now() - t2;

    console.log(`[BENCH P1] BestFit 10% (300k pts, 12k tgt, maxDist=15mm): ${ms1.toFixed(0)} ms (rms=${r1.rms.toFixed(4)}, n=${r1.n})`);
    console.log(`[BENCH P1] BestFit 10% (300k pts, 12k tgt, maxDist=25mm): ${ms2.toFixed(0)} ms (rms=${r2.rms.toFixed(4)}, n=${r2.n})`);
    expect(r1.n).toBeGreaterThan(100000);
    expect(r2.n).toBeGreaterThan(100000);
  }, 180000);

  it('Pillar 2: Colormap BVH build + query + smooth on heterogeneous CAD', () => {
    // Heterogeneous CAD: 100k fine fillet triangles + 200 giant planar triangles spanning the whole part
    const gridN = 224; // ~100k tris in dense patch
    const denseTris = gridN * gridN * 2;
    const giantTris = 200;
    const totalTris = denseTris + giantTris;
    const pos = new Float32Array((gridN + 1) * (gridN + 1) * 3 + giantTris * 9);
    const ix = new Uint32Array(totalTris * 3);
    const vid = (x: number, y: number) => y * (gridN + 1) + x;
    for (let y = 0; y <= gridN; y++) for (let x = 0; x <= gridN; x++) {
      const o = 3 * vid(x, y);
      pos[o] = (x / gridN) * 140 - 70;
      pos[o + 1] = (y / gridN) * 140 - 70;
      pos[o + 2] = 0.5 * Math.sin(x * 0.1) * Math.cos(y * 0.1);
    }
    let w = 0;
    for (let y = 0; y < gridN; y++) for (let x = 0; x < gridN; x++) {
      const a = vid(x, y), b = vid(x + 1, y), c = vid(x, y + 1), d = vid(x + 1, y + 1);
      ix[w++] = a; ix[w++] = b; ix[w++] = d;
      ix[w++] = a; ix[w++] = d; ix[w++] = c;
    }
    let baseV = (gridN + 1) * (gridN + 1);
    for (let g = 0; g < giantTris; g++) {
      const z = -20 - (g % 5) * 0.5;
      pos.set([-70, -70, z, 70, -70, z, 70, 70, z], baseV * 3);
      ix[w++] = baseV; ix[w++] = baseV + 1; ix[w++] = baseV + 2;
      baseV += 3;
    }
    const cadMesh = { positions: pos, indices: ix };

    const ptsN = 500_000;
    const scanPts = new Float32Array(ptsN * 3);
    const side = Math.ceil(Math.sqrt(ptsN));
    for (let i = 0; i < ptsN; i++) {
      scanPts[3 * i] = ((i % side) / side) * 140 - 70;
      scanPts[3 * i + 1] = (Math.floor(i / side) / side) * 140 - 70;
      scanPts[3 * i + 2] = 0.08 + (i % 13) * 0.01;
    }

    const tBvh = performance.now();
    const bvh = buildCadBvh(cadMesh);
    const bvhMs = performance.now() - tBvh;

    const out = new Float32Array(ptsN);
    const tQ = performance.now();
    writeBvhDistances(scanPts, bvh, cadMesh, 3, out);
    const qMs = performance.now() - tQ;

    const tSm = performance.now();
    const sm = averageDistancesAt(scanPts, out, 2);
    const smMs = performance.now() - tSm;

    console.log(`[BENCH P2] Colormap BVH build (${totalTris} tris): ${bvhMs.toFixed(0)} ms`);
    console.log(`[BENCH P2] Colormap query (${ptsN} pts, 1 thread): ${qMs.toFixed(0)} ms`);
    console.log(`[BENCH P2] Colormap smooth (${ptsN} pts, r=2mm): ${smMs.toFixed(0)} ms`);
    expect(sm.length).toBe(ptsN);
  }, 120000);

  it('Pillar 3: CAD Auto-mode (nominalAtPointer, sameSurfaceIds, wiresForFace, reextract)', () => {
    // 3A: nominalAtPointer on 3700 faces with dense arcs/lines
    clearNominalIndex();
    const faces: NominalFaceRef[] = [];
    for (let i = 0; i < 3700; i++) {
      const x = (i % 62) * (140 / 62) - 70;
      const y = Math.floor(i / 62) * (140 / 60) - 70;
      const edges: any[] = [];
      for (let e = 0; e < 8; e++) {
        edges.push({ kind: 'line', a: [x + e * 0.2, y, 0], b: [x + e * 0.2 + 0.5, y + 0.5, 0], mid: [x + e * 0.2 + 0.25, y + 0.25, 0], length: 0.7 });
      }
      for (let a = 0; a < 4; a++) {
        edges.push({ kind: 'circle', center: [x + a * 0.4, y + 1, 0], normal: [0, 0, 1], radius: 0.6, sweep: Math.PI, mid: [x + a * 0.4 + 0.6, y + 1, 0], length: Math.PI * 0.6 });
      }
      faces.push({ id: i, geom: { type: 'Ebene', origin: [x, y, 0], normal: [0, 0, 1], edges } });
    }
    const tCold = performance.now();
    nominalAtPointer(faces, 100, [faces[100].geom!.origin[0] + 0.1, faces[100].geom!.origin[1] + 0.1, 0], 'auto', 3);
    const coldMs = performance.now() - tCold;

    const tWarm = performance.now();
    for (let k = 0; k < 50; k++) {
      const id = 100 + k * 20;
      const o = faces[id].geom!.origin;
      nominalAtPointer(faces, id, [o[0] + 0.1, o[1] + 0.1, 0], 'auto', 3);
    }
    const warmMs = performance.now() - tWarm;

    // 3B: sameSurfaceIds x 20 on 4000 faces
    const cylFit: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 10, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const sFaces = [];
    for (let i = 0; i < 4000; i++) {
      const ang = (i % 36) * (Math.PI / 18);
      const cx = Math.floor(i / 36) * 40;
      const samples: Vec3[] = [];
      for (let k = 0; k < 8; k++) samples.push([cx + 10 * Math.cos(ang + k * 0.05), 10 * Math.sin(ang + k * 0.05), k]);
      sFaces.push({ id: i + 1, samples, geom: { type: 'Zylinder' as const, origin: [cx, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 10, t0: 0, t1: 8, edges: [] } });
    }
    const tShell = performance.now();
    for (let k = 0; k < 20; k++) sameSurfaceIds(sFaces, 1 + (k % 5) * 36, cylFit, false, 200);
    const shellMs = performance.now() - tShell;

    // 3C: wiresForFace on 50 faces with valid CAD wires and 4000 triangles each
    const wPos = new Float32Array(2100 * 3);
    const wIx = new Uint32Array(4000 * 3);
    for (let i = 0; i < 2100; i++) { wPos[3 * i] = (i % 45) * 0.5; wPos[3 * i + 1] = Math.floor(i / 45) * 0.5; wPos[3 * i + 2] = 0; }
    for (let t = 0; t < 4000; t++) { const a = t % 2000; wIx[3 * t] = a; wIx[3 * t + 1] = a + 1; wIx[3 * t + 2] = a + 45; }
    const wire: Vec3[][] = [[[0, 0, 0], [22, 0, 0], [22, 22, 0], [0, 22, 0]]];
    const tWire = performance.now();
    for (let k = 0; k < 50; k++) wiresForFace(wire, wPos, wIx);
    const wireMs = performance.now() - tWire;

    // 3D: reextract nominal plane on 1M scan points with 48-vertex boundary loop
    const nScan = 1_000_000;
    const pScan = new Float32Array(nScan * 3);
    const nScanArr = new Float32Array(nScan * 3);
    for (let i = 0; i < nScan; i++) {
      pScan[3 * i] = (i % 1000) * 0.14 - 70;
      pScan[3 * i + 1] = Math.floor(i / 1000) * 0.14 - 70;
      pScan[3 * i + 2] = ((i % 7) - 3) * 0.02;
      nScanArr[3 * i + 2] = 1;
    }
    const loop: Vec3[] = [];
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      loop.push([15 * Math.cos(a), 15 * Math.sin(a), 0]);
    }
    const planeFit: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
    const tReex = performance.now();
    const rx = reextract(planeFit, pScan, nScanArr, new Uint32Array(0), {
      maxDist: 1, sigma: 3, sigmaOn: true, maxAngleDeg: 20, angleOn: true, margin: 0, iterations: 5, faceLoops: [loop],
    }, [[0, 0, 0]]);
    const reexMs = performance.now() - tReex;

    console.log(`[BENCH P3] nominalAtPointer cold: ${coldMs.toFixed(0)} ms, 50 warm hovers: ${warmMs.toFixed(0)} ms`);
    console.log(`[BENCH P3] sameSurfaceIds x20 (4000 faces): ${shellMs.toFixed(0)} ms`);
    console.log(`[BENCH P3] wiresForFace x50 (4000 tris w/ valid wire): ${wireMs.toFixed(0)} ms`);
    console.log(`[BENCH P3] reextract nominal plane (1M pts, 48-v loop): ${reexMs.toFixed(0)} ms (kept=${rx.indices.length})`);
    expect(rx.indices.length).toBeGreaterThan(1000);
  }, 120000);
});
