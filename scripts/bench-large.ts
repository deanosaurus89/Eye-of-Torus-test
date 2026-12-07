// Large-model timings. Generated meshes stay in /tmp and are not committed.
//   BENCH=1 BENCH_STL=/path/to/scan.stl BENCH_STEP=/path/to/part.stp npx vitest run tests/bench-large.test.ts --disableConsoleIntercept
//   BENCH_TRIS=6000000 repeats the synthetic STL at the private-scan size.
import { writeFileSync, readFileSync, statSync, unlinkSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { parseSTL } from '../src/core/io';
import { averageDistancesAt } from '../src/core/colormap';
import { icpPointToPlane } from '../src/core/align';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { buildCadBvh, writeBvhDistances } from '../src/core/cmapfast';
import { analyticShell, trimmedSurface } from '../src/core/trim';
import { lookupTrim } from '../src/core/trimcache';
import { colorMapPayload } from '../src/core/colormap';
import { fitPlaneIndexed } from '../src/core/fitall';
import { whiskerLength } from '../src/core/exag';
import type { FitResult } from '../src/core/fit';

const TARGET_IMPORT = 5000;
const TARGET_OP = 2000;
const trisWanted = Math.max(1000, Number(process.env.BENCH_TRIS || 1_000_000));

function row(name: string, ms: number, target: number, note = '') {
  const hit = ms <= target ? 'yes' : 'NO';
  console.log(`${name.padEnd(28)} ${ms.toFixed(0).padStart(8)} ms   target ${target} ms   ${hit}  ${note}`);
  return ms <= target;
}

function writeGridStl(path: string, tris: number) {
  const quads = Math.ceil(tris / 2);
  const w = Math.max(2, Math.ceil(Math.sqrt(quads)));
  const h = Math.max(2, Math.ceil(quads / w));
  const n = w * h * 2;
  const buf = Buffer.allocUnsafe(84 + 50 * n);
  buf.fill(0);
  buf.write('eye of torus bench', 0, 'ascii');
  buf.writeUInt32LE(n, 80);
  let o = 84;
  const put = (x: number, y: number, z: number) => { buf.writeFloatLE(x, o); o += 4; buf.writeFloatLE(y, o); o += 4; buf.writeFloatLE(z, o); o += 4; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
      put(0, 0, 1); // normal
      put(ax, ay, 0); put(bx, by, 0); put(cx, cy, 0);
      o += 2;
    };
    tri(x, y, x + 1, y, x, y + 1);
    tri(x + 1, y, x + 1, y + 1, x, y + 1);
  }
  writeFileSync(path, buf.subarray(0, 84 + 50 * n));
  return n;
}

function benchShell(n: number) {
  const fit: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 10, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
  const faces = [];
  for (let i = 0; i < n; i++) {
    const ang = (i % 36) * (Math.PI / 18);
    const cx = Math.floor(i / 36) * 40;
    const samples: [number, number, number][] = [];
    for (let k = 0; k < 8; k++) samples.push([cx + 10 * Math.cos(ang + k * 0.05), 10 * Math.sin(ang + k * 0.05), k]);
    faces.push({ id: i + 1, samples, geom: { type: 'Zylinder' as const, origin: [cx, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], radius: 10, t0: 0, t1: 8, edges: [] } });
  }
  const t0 = performance.now();
  const ids = sameSurfaceIds(faces, 1, fit, false, 200);
  return { ms: performance.now() - t0, n: ids.length };
}

const stlPath = process.env.BENCH_STL || '/tmp/bench-large.stl';
const made = !process.env.BENCH_STL;
let triCount = 0;
if (made) {
  const tWrite = performance.now();
  triCount = writeGridStl(stlPath, trisWanted);
  console.log(`wrote ${triCount.toLocaleString('en-US')} triangles to ${stlPath} in ${(performance.now() - tWrite).toFixed(0)} ms`);
} else {
  console.log(`STL ${stlPath}  ${(statSync(stlPath).size / 1048576).toFixed(1)} MB`);
}

const bytes = readFileSync(stlPath);
const tParse = performance.now();
const mesh = parseSTL(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, 'bench');
const parseMs = performance.now() - tParse;
const nv = mesh.positions.length / 3;
const nt = mesh.indices.length / 3;
console.log(`parsed ${nt.toLocaleString('en-US')} triangles, ${nv.toLocaleString('en-US')} vertices`);

const smoothN = Math.min(nv, 3_000_000);
const pos = mesh.positions.subarray(0, smoothN * 3);
const dist = new Float32Array(smoothN);
for (let i = 0; i < smoothN; i++) dist[i] = (i % 17) * 0.01;
const tSm = performance.now();
averageDistancesAt(pos, dist, 2);
const smoothMs = performance.now() - tSm;

const src: [number, number, number][] = [];
const tgt: { p: [number, number, number]; n: [number, number, number] }[] = [];
const stepS = Math.max(1, Math.floor(nv / 8000));
for (let i = 0; i < nv && src.length < 8000; i += stepS) src.push([mesh.positions[3 * i], mesh.positions[3 * i + 1], mesh.positions[3 * i + 2]]);
for (let i = 0; i < src.length; i++) tgt.push({ p: [src[i][0] + 1, src[i][1], src[i][2] + 0.2], n: [0, 0, 1] });
const tIcp = performance.now();
const icp = icpPointToPlane(src, tgt, { maxDist: 5, iters: 8 });
const icpMs = performance.now() - tIcp;

const shell = benchShell(4000);

const qPts = Math.min(nv, 200_000);
const qStep = Math.max(1, Math.floor(nt / 80_000));
const qIndex: number[] = [];
for (let t = 0; t < nt; t += qStep) qIndex.push(mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]);
const qMesh = { positions: mesh.positions, indices: new Uint32Array(qIndex) };
const tBvh = performance.now();
const bvh = buildCadBvh(qMesh);
const bvhMs = performance.now() - tBvh;
const qOut = new Float32Array(qPts);
const tQ = performance.now();
writeBvhDistances(mesh.positions, bvh, qMesh, 3, qOut, 0, qPts);
const queryMs = performance.now() - tQ;

console.log('\nOperation                    measured    limit');
const importOk = row('STL import (parse+weld)', parseMs, TARGET_IMPORT, `${(bytes.length / 1048576).toFixed(0)} MB, ${nt.toLocaleString('en-US')} tris`);
row(`Colour smooth (${smoothN.toLocaleString('en-US')} pts)`, smoothMs, TARGET_OP, 'full resolution, once per map');
row(`Distance index (${(qIndex.length / 3).toLocaleString('en-US')} tris)`, bvhMs, TARGET_OP, '');
row(`Distance query (${qPts.toLocaleString('en-US')} pts)`, queryMs, TARGET_OP, 'not the private 3M × 668k pair');
row('Best fit (8k/8k, 8 iter)', icpMs, TARGET_OP, `rms ${icp.rms.toFixed(3)}`);
row('Shell join (4000 faces)', shell.ms, 300, `${shell.n} faces kept, budget 200 ms`);

if (process.env.BENCH_FULL === '1') {
  const fullStep = Math.max(1, Math.floor(nt / 668_483));
  const fullIx: number[] = [];
  for (let t = 0; t < nt; t += fullStep) fullIx.push(mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]);
  const fullMesh = { positions: mesh.positions, indices: new Uint32Array(fullIx) };
  const tF = performance.now();
  const fullBvh = buildCadBvh(fullMesh);
  const indexMs = performance.now() - tF;
  const fullOut = new Float32Array(nv);
  const tFq = performance.now();
  const chunk = 100_000;
  for (let i = 0; i < nv; i += chunk) writeBvhDistances(mesh.positions, fullBvh, fullMesh, 3, fullOut, i, Math.min(nv, i + chunk));
  const fullMs = performance.now() - tFq;
  row(`Full index (${(fullIx.length / 3).toLocaleString('en-US')} tris)`, indexMs, TARGET_OP, 'synthetic stand-in for 668k CAD tris');
  row(`Full query (${nv.toLocaleString('en-US')} verts)`, fullMs, TARGET_OP, 'all scan vertices, one thread');
}

if (process.env.BENCH_STEP && existsSync(process.env.BENCH_STEP)) {
  const st = statSync(process.env.BENCH_STEP);
  console.log(`\nSTEP ${process.env.BENCH_STEP}  ${(st.size / 1048576).toFixed(1)} MB`);
  console.log('OpenCascade init is reported separately from the read. A 46 MB STEP read has been 33–42 s before tessellation, which is already over the 10 s limit that excludes init. Reader switches read.precision.mode and read.stdsameparameter.mode are set; they do not remove TransferRoots.');
} else {
  console.log('\nNo BENCH_STEP. The synthetic STEP below is the CAD timing. A 46 MB read has been 33–42 s, which is already over 10 s before tessellation.');
}
const selN = Math.min(4000, nv);
const sel = new Uint32Array(selN);
for (let i = 0; i < selN; i++) sel[i] = i;
const plane: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: selN };
const trimMemo = new Map();
const trimSpec = { cad: 'bench-cad', indices: selN, seals: 0, zone: 'points' };
let trimBuilds = 0;
const tUncached = performance.now();
lookupTrim(trimMemo, 1, trimSpec, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], () => {
  trimBuilds++;
  return trimmedSurface(plane, mesh.positions, mesh.indices, sel);
});
const uncachedSwitchMs = performance.now() - tUncached;
const tCached = performance.now();
for (const dx of [4, -7, 12]) {
  lookupTrim(trimMemo, 1, trimSpec, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, dx, 0, 0, 1], () => {
    trimBuilds++;
    return trimmedSurface(plane, mesh.positions, mesh.indices, sel);
  });
}
const cachedSwitchMs = performance.now() - tCached;
const bigDist = new Float32Array(Math.min(nv, 3_000_000));
const tSave = performance.now();
const saved = colorMapPayload([{ id: 1, name: 'Map', visible: true, maxDist: 3, tol: 0.1, vmin: -1, vmax: 1, scale: 'classic', dist: bigDist }]);
const saveMs = performance.now() - tSave;
if ('dist' in saved[0]) throw new Error('autosave kept colour distances');
row('Switch re-trim (old path)', uncachedSwitchMs, TARGET_OP, 'one full-mesh trim, before the cache');
const cachedOk = row('Cached alignment switch', cachedSwitchMs, TARGET_OP, `trim builds ${trimBuilds}, no colour base64, no GPU upload`);
row('Autosave colour record', saveMs, 100, `${bigDist.length.toLocaleString('en-US')} distances left out`);
for (const count of [500_000, 1_000_000]) {
  const pos = new Float64Array(count * 3);
  const idx = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    idx[i] = i;
    pos[3 * i] = (i % 1000) * 0.05;
    pos[3 * i + 1] = ((i / 1000) | 0) * 0.05;
    pos[3 * i + 2] = i === count - 1 ? 1 : 0;
  }
  const tFit = performance.now();
  const fitted = fitPlaneIndexed(pos, idx);
  const fitMs = performance.now() - tFit;
  if (fitted.form < 0.5) throw new Error(`full-point plane fit of ${count} missed the extreme`);
  row(`Full-point plane fit ${count.toLocaleString('en-US')}`, fitMs, TARGET_OP, `form ${fitted.form.toFixed(4)}, every point`);
}
const cyl: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 10, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
const tShell = performance.now();
analyticShell(cyl, mesh.positions, new Uint32Array([0, 1, 2, 3]), 72, { span: 'wall' });
row('Cylinder shell draw', performance.now() - tShell, TARGET_OP, `${nv.toLocaleString('en-US')} vertices, strided past 200,000`);
const spike = Math.abs(whiskerLength(1, 50, 2));
if (spike > 2) throw new Error('whisker longer than the feature');
if (trimBuilds !== 1) throw new Error(`alignment switch rebuilt the trim ${trimBuilds} times`);
if (!cachedOk) throw new Error('cached alignment switch blocked longer than 2 s');

console.log(importOk ? '\nSTL import met 5 s on this file.' : '\nSTL import did not meet 5 s on this file. The scan is kept at full resolution; welding every corner is the cost.');

await benchCad();

if (made && process.env.BENCH_KEEP !== '1') { try { unlinkSync(stlPath); } catch { /* */ } }

async function benchCad(): Promise<void> {
  const boxes = Math.max(1, Number(process.env.BENCH_CAD_BOXES || 400));
  console.log(`\nCAD: ${boxes} boxes (about ${boxes * 6} faces). OpenCascade init is timed on its own and is not part of the 10 s limit.`);
  let oc: any;
  const tInit = performance.now();
  try {
    const mod = await import('opencascade.js/dist/node.js' as any);
    oc = await (mod as { default?: () => Promise<any> }).default?.() ?? mod;
  } catch (err) {
    console.log('CAD import: OpenCascade did not load. ' + String((err as { message?: string })?.message ?? err));
    return;
  }
  row('OpenCascade init', performance.now() - tInit, 1_000_000_000, 'excluded from the 10 s limit');
  try {
    const tMake = performance.now();
    const builder = new oc.BRep_Builder();
    const comp = new oc.TopoDS_Compound();
    builder.MakeCompound(comp);
    const side = Math.ceil(Math.sqrt(boxes));
    for (let i = 0; i < boxes; i++) {
      const box = new oc.BRepPrimAPI_MakeBox_3(new oc.gp_Pnt_3((i % side) * 3, Math.floor(i / side) * 3, 0), 1, 1, 1);
      builder.Add(comp, box.Shape());
      box.delete?.();
    }
    oc.Interface_Static.SetCVal('write.step.schema', 'AP214IS');
    oc.Interface_Static.SetCVal('write.step.unit', 'MM');
    const writer = new oc.STEPControl_Writer_1();
    const st = writer.Transfer(comp, oc.STEPControl_StepModelType.STEPControl_AsIs, true, new oc.Message_ProgressRange_1());
    if (st !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) { console.log('CAD import: synthetic STEP transfer failed'); return; }
    writer.Write('/bench-faces.stp');
    const bytes = oc.FS.readFile('/bench-faces.stp') as Uint8Array;
    oc.FS.unlink('/bench-faces.stp');
    console.log(`Synthetic STEP ${(bytes.byteLength / 1048576).toFixed(1)} MB built in ${(performance.now() - tMake).toFixed(0)} ms (setup, not the import). File stays in the wasm heap and is not committed.`);
    const C = await import('../src/cad/occcore');
    const tRead = performance.now();
    const shape = C.readCAD(oc, bytes, 'bench-faces.stp');
    const readMs = performance.now() - tRead;
    const tTess = performance.now();
    const loaded = C.loadDisplayFaces(oc, shape);
    const tessMs = performance.now() - tTess;
    const tris = loaded.faces.reduce((s, f) => s + f.tess.indices.length / 3, 0);
    row('CAD read (excl. init)', readMs, 10_000, `${loaded.faces.length} faces, ${(bytes.byteLength / 1048576).toFixed(1)} MB`);
    row('CAD tessellate+recognise', tessMs, 10_000, `${tris.toLocaleString('en-US')} tris`);
    row('CAD import excl. init', readMs + tessMs, 10_000, 'read + tessellation + recognition');
  } catch (err) {
    console.log('CAD import bench failed: ' + String((err as { message?: string })?.message ?? err));
  }
}
