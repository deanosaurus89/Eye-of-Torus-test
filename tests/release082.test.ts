import { describe, expect, it } from 'vitest';
import { jointShell, sameSurfaceIds } from '../src/core/cadjoin';
import { refitMeasuredCurve } from '../src/core/cadnominal';
import { fitPlane } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 12 };

function patch(ang0: number, sweep: number, radius: number): Vec3[] {
  const out: Vec3[] = [];
  const inset = 0.03;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const a = ang0 + inset + ((sweep - 2 * inset) * i) / 7;
    out.push([radius * Math.cos(a), radius * Math.sin(a), j * 2]);
  }
  return out;
}

describe('full shell from a bad half-fit', () => {
  it('joins two, three and four cylinder patches, and a cone pair, and leaves a bore out', () => {
    const halves = [patch(0, Math.PI, 8), patch(Math.PI, Math.PI, 8)];
    const bad = { type: 'Zylinder' as const, center: [1.5, -1, 5] as Vec3, normal: [0.3, 0.2, 0.9] as Vec3, radius: 11, length: 10, ...Z };
    expect(jointShell('Zylinder', bad, halves[0], halves[1])!.radius).toBeGreaterThan(7.5);
    expect(jointShell('Zylinder', bad, halves[0], halves[1])!.radius).toBeLessThan(8.5);
    const two = [
      { id: 1, geom: null, samples: halves[0] },
      { id: 2, geom: null, samples: halves[1] },
      { id: 9, geom: null, samples: halves[1].map((p) => [p[0] + 70, p[1], p[2]] as Vec3) },
    ];
    expect(sameSurfaceIds(two, 1, bad).slice().sort((a, b) => a - b)).toEqual([1, 2]);

    const thirds = [0, 1, 2].map((k) => ({ id: k + 1, geom: null, samples: patch(k * 2 * Math.PI / 3, 2 * Math.PI / 3, 8) }));
    expect(sameSurfaceIds(thirds, 1, bad).slice().sort((a, b) => a - b)).toEqual([1, 2, 3]);
    const quarters = [0, 1, 2, 3].map((k) => ({ id: k + 1, geom: null, samples: patch(k * Math.PI / 2, Math.PI / 2, 8) }));
    expect(sameSurfaceIds(quarters, 1, bad).slice().sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);

    const ha = 0.3;
    const conePts = (ang0: number) => {
      const out: Vec3[] = [];
      for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
        const a = ang0 + 0.04 + ((Math.PI - 0.08) * i) / 7;
        const t = 12 + j * 2;
        const r = t * Math.tan(ha);
        out.push([r * Math.cos(a), r * Math.sin(a), t] as Vec3);
      }
      return out;
    };
    const coneFit = { type: 'Kegel' as const, center: [0, 0, 16] as Vec3, apex: [0, 0, 0] as Vec3, normal: [0.15, 0, 0.99] as Vec3, radius: 6, halfAngle: ha + 0.08, length: 12, ...Z };
    expect(sameSurfaceIds([
      { id: 1, geom: null, samples: conePts(0) },
      { id: 2, geom: null, samples: conePts(Math.PI) },
    ], 1, coneFit).slice().sort((a, b) => a - b)).toEqual([1, 2]);
  });
});

describe('curve support plane', () => {
  it('refits a circle on an automatic plane, a ring of the same points, and an existing plane', () => {
    const pts: Vec3[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push([4 * Math.cos(a), 4 * Math.sin(a), 2]);
    }
    const nominal = { type: 'Kreis' as const, center: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 4, ...Z };
    const auto = refitMeasuredCurve(nominal, pts, null);
    expect(auto.type).toBe('Kreis');
    expect(auto.radius).toBeGreaterThan(3.8);
    expect(auto.radius).toBeLessThan(4.2);
    expect(Math.abs(auto.center[2] - 2)).toBeLessThan(0.05);
    const ring = refitMeasuredCurve(nominal, pts, fitPlane(pts));
    expect(Math.abs(ring.center[2] - auto.center[2])).toBeLessThan(0.05);
    const existing = { type: 'Ebene' as const, center: [0, 0, 5] as Vec3, normal: [0, 0, 1] as Vec3, ...Z };
    const onPlane = refitMeasuredCurve(nominal, pts, existing);
    expect(Math.abs(onPlane.center[2] - 5)).toBeLessThan(0.05);
    const linePts: Vec3[] = [[0, 0, 1], [5, 0, 1], [10, 0.1, 1], [15, 0, 1]];
    const line = refitMeasuredCurve({ type: 'Linie', center: [0, 0, 0], normal: [1, 0, 0], ...Z }, linePts, null);
    expect(line.type).toBe('Linie');
    expect(line.length).toBeGreaterThan(10);
  });
});
