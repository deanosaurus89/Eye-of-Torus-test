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

  it('keeps every point when the choice is all points', () => {
    expect(voxelIndices(grid(4), 1)).toBeNull();
  });

  it('spreads 1/4 of a grid across the square, in a fixed order', () => {
    const pos = grid(8);
    const a = voxelIndices(pos, 4)!;
    const b = voxelIndices(pos, 4)!;
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(a.length).toBeGreaterThan(8);
    expect(a.length).toBeLessThanOrEqual(16);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const i of a) {
      x0 = Math.min(x0, pos[3 * i]); x1 = Math.max(x1, pos[3 * i]);
      y0 = Math.min(y0, pos[3 * i + 1]); y1 = Math.max(y1, pos[3 * i + 1]);
    }
    expect(x0).toBe(0);
    expect(y0).toBe(0);
    expect(x1).toBeGreaterThanOrEqual(4);
    expect(y1).toBeGreaterThanOrEqual(4);
  });
});
