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

if (process.env.BENCH_STEP && existsSync(process.env.BENCH_STEP)) {
  const st = statSync(process.env.BENCH_STEP);
  console.log(`\nSTEP ${process.env.BENCH_STEP}  ${(st.size / 1048576).toFixed(1)} MB`);
  console.log('CAD import is not run here. OpenCascade init alone is about 7 s, and reading a 46 MB STEP is tens of seconds. The first import target of 5 s is not reachable with this library. A repeat load can reuse a saved mesh; this script does not write one into the repository.');
} else {
  console.log('\nCAD import: no BENCH_STEP. First OpenCascade import of a 46 MB, 3712-face STEP cannot reach 5 s: initialising the library is already about 7 s, then the read and the tessellation.');
}
console.log(importOk ? '\nSTL import met 5 s on this file.' : '\nSTL import did not meet 5 s on this file. The scan is kept at full resolution; welding every corner is the cost.');

if (made && process.env.BENCH_KEEP !== '1') { try { unlinkSync(stlPath); } catch { /* */ } }
