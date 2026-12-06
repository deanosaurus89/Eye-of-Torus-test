import { describe, expect, it } from 'vitest';
import { radiusGap } from '../src/core/cadnominal';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { edgeSegments } from '../src/core/cadedge';
import { whiskerLength } from '../src/core/exag';
import { uniformStride, FIT_POINT_CAP } from '../src/core/fitcap';
import { icpPointToPlane } from '../src/core/align';
import { asNode, nodeToJSON } from '../src/core/featuremodel';
import type { FitResult } from '../src/core/fit';
import { applyPose } from '../src/core/trimcache';

describe('2026.0.88 features on a large aligned scan', () => {
  it('warns on a small radius that leaves the nominal', () => {
    expect(radiusGap(0.3, 0.595)).toBeGreaterThan(0.2);
    expect(radiusGap(8.5, 9.15)).toBeGreaterThan(0.5);
    expect(radiusGap(6.02, 6.1)).toBeNull();
  });

  it('keeps the clicked cylinder and does not take a different hole', () => {
    const big: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 30, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const ring = (r: number, z: number) => {
      const pts: [number, number, number][] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        pts.push([r * Math.cos(a), r * Math.sin(a), z]);
      }
      return pts;
    };
    const cyl = (id: number, r: number) => ({
      id, samples: ring(r, 0),
      geom: { type: 'Zylinder' as const, origin: [0, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], radius: r, t0: -5, t1: 5, edges: [] },
    });
    const ids = sameSurfaceIds([cyl(1, 30), cyl(2, 6)], 1, big, false, 50);
    expect(ids).toEqual([1]);
  });

  it('draws CAD edges as separate segments and skips a chord across the part', () => {
    const loop: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [40, 40, 0], [41, 40, 0]];
    const seg = edgeSegments(loop);
    const pairs = seg.length / 6;
    expect(pairs).toBeGreaterThan(0);
    for (let i = 0; i < seg.length; i += 6) {
      const d = Math.hypot(seg[i + 3] - seg[i], seg[i + 4] - seg[i + 1], seg[i + 5] - seg[i + 2]);
      expect(d).toBeLessThan(5);
    }
  });

  it('caps whiskers on a small feature with a large deviation', () => {
    const shown = whiskerLength(1, 50, 2);
    expect(Math.abs(shown)).toBeLessThanOrEqual(2);
    expect(Math.abs(shown)).toBeGreaterThan(1);
    expect(Math.abs(whiskerLength(0.05, 50, 80))).toBeLessThan(20);
  });

  it('stores the alignment id on the feature', () => {
    const fit: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const node = asNode({ id: 4, name: 'Plane 1', type: 'Ebene', alignId: 3, ist: { source: 'extracted', pointCount: 4, method: 'aus Soll', fit } });
    const json = nodeToJSON(node);
    expect(json.alignId).toBe(3);
    const again = asNode(json as object);
    expect((again as { alignId?: number }).alignId).toBe(3);
  });

  it('puts extracted points on the face after a non-identity alignment', () => {
    const pose = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1];
    const local = new Float32Array([0, 0, 0, 1, 0, 0]);
    const world = applyPose(local, pose);
    expect(world[0]).toBeCloseTo(10);
    expect(world[3]).toBeCloseTo(11);
    const back = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const same = applyPose(local, back);
    expect(same[0]).toBe(0);
  });

  it('fits a uniform sample and recovers the same shift on a small and a larger cloud', () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => i);
    const sample = uniformStride(rows);
    expect(sample.length).toBeLessThanOrEqual(FIT_POINT_CAP);
    expect(sample[0]).toBe(0);
    expect(sample[sample.length - 1]).toBeLessThan(50_000);
    const cloud = (n: number) => {
      const src: [number, number, number][] = [];
      const tgt: { p: [number, number, number]; n: [number, number, number] }[] = [];
      const side = Math.max(4, Math.round(Math.sqrt(n / 2)));
      for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
        src.push([i, j, 0]);
        tgt.push({ p: [i + 1, j, 0], n: [0, 0, 1] });
        src.push([0, j, i]);
        tgt.push({ p: [1, j, i], n: [1, 0, 0] });
      }
      return icpPointToPlane(src, tgt, { maxDist: 3, iters: 15 });
    };
    const small = cloud(400);
    const large = cloud(2000);
    for (let k = 0; k < 16; k++) expect(Math.abs(small.matrix[k] - large.matrix[k])).toBeLessThan(0.05);
    expect(Math.abs(small.rms - large.rms)).toBeLessThan(0.05);
    expect(large.n).toBeGreaterThan(small.n);
  });
});
