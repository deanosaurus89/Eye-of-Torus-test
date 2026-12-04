import { describe, expect, it } from 'vitest';
import { COLOR_SCALES, scaleColor, signedDistances, type Tri } from '../src/core/colormap';
import { buildCadBvh, writeBvhDistances } from '../src/core/cmapfast';
import { getDec, setDec } from '../src/core/display';
import { isMinusEvent } from '../src/ui/numfield';

describe('color scales', () => {
  it('offers the preset list and keeps each ramp distinct from classic', () => {
    expect(COLOR_SCALES.length).toBeGreaterThanOrEqual(10);
    const classic = scaleColor('classic', 1.2, -2, 2, 0.1)!;
    const viridis = scaleColor('viridis', 1.2, -2, 2, 0.1)!;
    expect(viridis).not.toEqual(classic);
    expect(scaleColor('safe', -1.2, -2, 2, 0.1)![2]).toBeGreaterThan(scaleColor('safe', 1.2, -2, 2, 0.1)![2]);
  });
});

describe('controls entry', () => {
  it('treats a German minus key and the numpad as a minus', () => {
    expect(isMinusEvent({ key: '-', code: 'Slash' })).toBe(true);
    expect(isMinusEvent({ key: '-', code: 'NumpadSubtract' })).toBe(true);
    expect(isMinusEvent({ key: '−', code: 'Minus' })).toBe(true);
    expect(isMinusEvent({ key: '/', code: 'Slash', shiftKey: true })).toBe(false);
  });

  it('follows the global decimal-places setting', () => {
    const prev = getDec();
    setDec(2);
    expect((86.000023).toFixed(getDec())).toBe('86.00');
    setDec(prev);
  });
});

describe('color map at scan size', () => {
  it('measures 148k points against 298k triangles', () => {
    const trisN = 298000;
    const ptsN = 148000;
    const side = Math.ceil(Math.sqrt(trisN));
    const positions = new Float32Array(trisN * 9);
    const indices = new Uint32Array(trisN * 3);
    for (let i = 0; i < trisN; i++) {
      const x = (i % side) * 1.2, y = Math.floor(i / side) * 1.2;
      const b = i * 3;
      positions.set([x, y, 0, x + 1, y, 0.05, x, y + 1, -0.05], i * 9);
      indices.set([b, b + 1, b + 2], i * 3);
    }
    const pts = new Float32Array(ptsN * 3);
    for (let i = 0; i < ptsN; i++) {
      pts[3 * i] = (i % 400) * 0.9;
      pts[3 * i + 1] = Math.floor(i / 400) * 0.9;
      pts[3 * i + 2] = (i % 9) * 0.04;
    }
    const mesh = { positions, indices };
    const tBuild = performance.now();
    const bvh = buildCadBvh(mesh);
    const buildMs = performance.now() - tBuild;
    const out = new Float32Array(ptsN);
    const tQuery = performance.now();
    writeBvhDistances(pts, bvh, mesh, 3, out);
    const queryMs = performance.now() - tQuery;
    const finite = out.reduce((n, v) => n + (Number.isFinite(v) ? 1 : 0), 0);
    console.log(`cmap 148k x 298k: build ${buildMs.toFixed(0)} ms, query ${queryMs.toFixed(0)} ms, finite ${finite}`);
    expect(finite).toBeGreaterThan(1000);
    expect(buildMs + queryMs).toBeLessThan(15000);
  }, 20000);
});

describe('color map index', () => {
  it('matches the grid query and is faster on a dense patch', () => {
    const tris: Tri[] = [];
    const positions: number[] = [];
    const indices: number[] = [];
    const n = 40;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = positions.length / 3;
      positions.push(x, y, 0, x + 1, y, 0, x, y + 1, 0);
      indices.push(i, i + 1, i + 2);
      tris.push({ a: [x, y, 0], b: [x + 1, y, 0], c: [x, y + 1, 0] });
    }
    const count = 2500;
    const pts = new Float32Array(count * 3);
    const asVec = [];
    for (let i = 0; i < count; i++) {
      const x = (i % 50) * 0.8, y = Math.floor(i / 50) * 0.8, z = (i % 7) * 0.05;
      pts[3 * i] = x; pts[3 * i + 1] = y; pts[3 * i + 2] = z;
      asVec.push([x, y, z] as [number, number, number]);
    }
    const mesh = { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
    const t0 = performance.now();
    const grid = signedDistances(asVec, tris, 2);
    const gridMs = performance.now() - t0;
    const bvh = buildCadBvh(mesh);
    const fast = new Float32Array(count);
    const t1 = performance.now();
    writeBvhDistances(pts, bvh, mesh, 2, fast);
    const fastMs = performance.now() - t1;
    let agree = 0;
    for (let i = 0; i < count; i++) {
      if (!Number.isFinite(grid[i]) && !Number.isFinite(fast[i])) agree++;
      else if (Number.isFinite(grid[i]) && Number.isFinite(fast[i]) && Math.abs(grid[i] - fast[i]) < 0.05) agree++;
    }
    expect(agree / count).toBeGreaterThan(0.9);
    expect(fastMs).toBeLessThan(gridMs);
    console.log(`cmap timing sample: grid ${gridMs.toFixed(1)} ms, bvh ${fastMs.toFixed(1)} ms, points ${count}, tris ${tris.length}`);
  });
});
