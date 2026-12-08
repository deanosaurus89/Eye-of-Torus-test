import { describe, expect, it } from 'vitest';
import { voxelIndices } from '../src/core/subsample';

describe('best-fit subsampling', () => {
  const grid = (n: number) => {
    const p = new Float32Array(n * n * 3);
    let k = 0;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      p[k++] = x; p[k++] = y; p[k++] = 0;
    }
    return p;
  };
  const span = (pos: Float32Array, ids: Uint32Array) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const i of ids) {
      x0 = Math.min(x0, pos[3 * i]); x1 = Math.max(x1, pos[3 * i]);
      y0 = Math.min(y0, pos[3 * i + 1]); y1 = Math.max(y1, pos[3 * i + 1]);
    }
    return { x0, x1, y0, y1 };
  };

  it('keeps every point at 100 %', () => {
    expect(voxelIndices(grid(4), 100)).toBeNull();
  });

  it('keeps about the requested share, spread across the square, in a fixed order', () => {
    const pos = grid(10);
    for (const percent of [50, 25, 10, 1]) {
      const a = voxelIndices(pos, percent)!;
      const b = voxelIndices(pos, percent)!;
      expect(Array.from(a), String(percent)).toEqual(Array.from(b));
      const want = Math.round(100 * percent / 100);
      expect(a.length, String(percent)).toBeGreaterThanOrEqual(Math.max(1, want * 0.5));
      expect(a.length, String(percent)).toBeLessThanOrEqual(want);
      const box = span(pos, a);
      expect(box.x0, String(percent)).toBe(0);
      expect(box.y0, String(percent)).toBe(0);
      if (percent > 1) {
        expect(box.x1, String(percent)).toBeGreaterThanOrEqual(6);
        expect(box.y1, String(percent)).toBeGreaterThanOrEqual(6);
      }
    }
  });
});
