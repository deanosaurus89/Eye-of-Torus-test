import { describe, expect, it } from 'vitest';
import { autoPrealign, transformPoint, type Mat4 } from '../src/core/align';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { nominalAtPointer, slotAcross, type CadAnalytic, type CadCurve } from '../src/core/cadnominal';
import { PICK_NEED, pickGuide, slotFromPicks } from '../src/core/pickfit';
import type { Vec3 } from '../src/core/linalg';

function halfSamples(ang0: number, noise = 0.35): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) {
    const a = ang0 + (Math.PI * i) / 8;
    const z = j * 2.5;
    const wobble = ((i * 5 + j * 3) % 5 - 2) * noise;
    out.push([(10 + wobble) * Math.cos(a), (10 + wobble) * Math.sin(a), z]);
  }
  return out;
}

describe('full shell default', () => {
  it('merges noisy unsewn half-cylinders with opposite axes, and Half-shell keeps one face', () => {
    const fit = { type: 'Zylinder' as const, center: [0, 0, 7.5] as Vec3, normal: [0, 0, 1] as Vec3, radius: 10, length: 15, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 20 };
    const a: CadAnalytic = { type: 'Zylinder', origin: [0, 0, 7.5], normal: [0, 0, 1], radius: 10.1, edges: [] };
    const b: CadAnalytic = { type: 'Zylinder', origin: [0.2, -0.1, 7.6], normal: [0, 0, -1], radius: 9.8, edges: [] };
    const far: CadAnalytic = { type: 'Zylinder', origin: [80, 0, 7.5], normal: [0, 0, 1], radius: 10, edges: [] };
    const faces = [
      { id: 1, geom: a, samples: halfSamples(0) },
      { id: 2, geom: b, samples: halfSamples(Math.PI, 0.4) },
      { id: 3, geom: far, samples: halfSamples(0).map((p) => [p[0] + 80, p[1], p[2]] as Vec3) },
    ];
    expect(sameSurfaceIds(faces, 1, fit).slice().sort((x, y) => x - y)).toEqual([1, 2]);
    expect(sameSurfaceIds(faces, 1, fit, true)).toEqual([1]);
  });
});

describe('slot across faces and 5 picks', () => {
  it('finds a slot whose arcs and sides are on different faces', () => {
    const arcs: CadCurve[] = [
      { kind: 'circle', mid: [12, 0, 0], length: Math.PI * 4, center: [8, 0, 0], normal: [0, 0, 1], radius: 4, ang0: 0, sweep: Math.PI, a: [8, 4, 0], b: [8, -4, 0] },
      { kind: 'circle', mid: [-12, 0, 0], length: Math.PI * 4, center: [-8, 0, 0], normal: [0, 0, 1], radius: 4, ang0: 0, sweep: Math.PI, a: [-8, 4, 0], b: [-8, -4, 0] },
    ];
    const lines: CadCurve[] = [
      { kind: 'line', mid: [0, 4, 0], length: 16, a: [-8, 4, 0], b: [8, 4, 0] },
      { kind: 'line', mid: [0, -4, 0], length: 16, a: [8, -4, 0], b: [-8, -4, 0] },
    ];
    const faces = [
      { id: 1, geom: { type: 'Ebene' as const, origin: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, edges: arcs } },
      { id: 2, geom: { type: 'Ebene' as const, origin: [0, 4, 0] as Vec3, normal: [0, 1, 0] as Vec3, edges: lines } },
    ];
    const hit = slotAcross(faces, [8, 3.8, 0.2], 2);
    expect(hit?.pick.fit.type).toBe('Langloch');
    expect(hit?.pick.fit.width).toBeCloseTo(8, 1);
    const auto = nominalAtPointer(faces, 2, [0, 4, 0.2], 'auto', 2);
    expect(auto?.pick.fit.type).toBe('Langloch');
  });

  it('builds the slot from 3 + 2 picks and previews after the fourth', () => {
    expect(PICK_NEED.Langloch).toBe(5);
    expect(pickGuide('Langloch', 2)).toContain('3');
    expect(pickGuide('Langloch', 4)).toContain('1/2');
    const live = slotFromPicks([[4, 0, 0], [0, 4, 0], [-4, 0, 0], [24, 0, 0]]);
    expect(live.type).toBe('Langloch');
    expect(live.radius).toBeCloseTo(4, 1);
    const fit = slotFromPicks([[4, 0, 0], [0, 4, 0], [-4, 0, 0], [24, 0, 0], [20, 4, 0]]);
    expect(fit.center[0]).toBeGreaterThan(8);
    expect(fit.center[0]).toBeLessThan(14);
    expect(fit.width).toBeCloseTo(8, 1);
  });
});

describe('auto pre-alignment', () => {
  it('recovers a large rotation and shift of a block', () => {
    const src: Vec3[] = [];
    const faces: { o: Vec3; n: Vec3 }[] = [
      { o: [12, 0, 0], n: [1, 0, 0] }, { o: [-12, 0, 0], n: [-1, 0, 0] },
      { o: [0, 5, 0], n: [0, 1, 0] }, { o: [0, -5, 0], n: [0, -1, 0] },
      { o: [0, 0, 3], n: [0, 0, 1] }, { o: [0, 0, -3], n: [0, 0, -1] },
    ];
    for (const f of faces) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const u: Vec3 = Math.abs(f.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const v: Vec3 = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]];
      src.push([f.o[0] + u[0] * i * 2 + v[0] * j * 1.2, f.o[1] + u[1] * i * 2 + v[1] * j * 1.2, f.o[2] + u[2] * i * 2 + v[2] * j * 1.2]);
    }
    const T: Mat4 = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 40, -15, 8, 1];
    const dst = src.map((p, i) => {
      const q = transformPoint(T, p);
      const n = faces[Math.floor(i / 25) % faces.length].n;
      const nn = [-n[1], n[0], n[2]] as Vec3;
      return { p: [q[0] + ((i % 3) - 1) * 0.05, q[1], q[2]] as Vec3, n: nn };
    });
    const fit = autoPrealign(src, dst);
    const mid = src.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]] as Vec3, [0, 0, 0] as Vec3).map((v) => v / src.length) as Vec3;
    const got = transformPoint(fit.matrix, mid);
    const want = transformPoint(T, mid);
    expect(Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2])).toBeLessThan(1);
    expect(fit.rms).toBeLessThan(1);
  });
});
