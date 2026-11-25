// 2026.0.75.1: an angle extension line only continues a leg that stops short of the arc.
import { describe, expect, it } from 'vitest';
import { dot, norm, sub, unit, type Vec3 } from '../src/core/linalg';
import { angleExtensionLines, arcOvershoot, arcPicture, legLengthsOnRays } from '../src/core/dimplace';

const N: Vec3 = [0, 0, 1];
const V: Vec3 = [0, 0, 0];
const A: Vec3 = [1, 0, 0];
const leg = (deg: number): Vec3 => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), 0];
const alongs = [0.2, 0.5, 0.85, -0.05, -0.8, -1.5, 1.05, 1.6, 2.4];

function endPast(ray: Vec3, radius: number): number {
  return radius + Math.max(0.4, arcOvershoot(radius));
}

function expectOnLeg(seg: [Vec3, Vec3] | null, ray: Vec3, legLength: number, radius: number) {
  expect(seg).not.toBeNull();
  const [a, b] = seg!;
  const u = unit(ray);
  const dir = unit(sub(b, a));
  expect(dot(dir, u)).toBeGreaterThan(0.999);
  expect(dot(a, u)).toBeCloseTo(legLength, 4);
  expect(dot(b, u)).toBeCloseTo(endPast(ray, radius), 4);
  expect(Math.abs(dot(a, N))).toBeLessThan(1e-6);
  expect(dot(a, u)).toBeGreaterThanOrEqual(legLength - 1e-6);
  expect(dot(b, u)).toBeGreaterThanOrEqual(dot(a, u));
}

describe('angle extension lines stay on the legs', () => {
  const cases: { name: string; variant: 'acute' | 'supplement' | 'explement'; flip: boolean; deg: number }[] = [
    { name: 'acute 90', variant: 'acute', flip: false, deg: 90 },
    { name: 'acute 10', variant: 'acute', flip: false, deg: 10 },
    { name: 'opposite acute', variant: 'acute', flip: true, deg: 90 },
    { name: 'supplement', variant: 'supplement', flip: false, deg: 90 },
    { name: 'opposite supplement', variant: 'supplement', flip: true, deg: 90 },
    { name: '360−x', variant: 'explement', flip: false, deg: 90 },
    { name: '360−(180−x)', variant: 'explement', flip: true, deg: 90 },
    { name: '360−x of 10', variant: 'explement', flip: false, deg: 10 },
  ];

  for (const c of cases) {
    it(`${c.name}: none inside the legs, and the same lines in every region`, () => {
      const pic = arcPicture(A, leg(c.deg), N, c.variant, c.flip, null);
      const radius = 25;
      const covered = alongs.map((along) => angleExtensionLines(V, pic.ray0, pic.ray1, radius, 40, 55, along, along));
      for (const lines of covered) {
        expect(lines[0]).toBeNull();
        expect(lines[1]).toBeNull();
      }
      const first = angleExtensionLines(V, pic.ray0, pic.ray1, radius, 8, 12, alongs[0], 0.4);
      expectOnLeg(first[0], pic.ray0, 8, radius);
      expectOnLeg(first[1], pic.ray1, 12, radius);
      for (const along of alongs) {
        const lines = angleExtensionLines(V, pic.ray0, pic.ray1, radius, 8, 12, along, along + 0.2);
        expect(lines[0]![0]).toEqual(first[0]![0]);
        expect(lines[0]![1]).toEqual(first[0]![1]);
        expect(lines[1]![0]).toEqual(first[1]![0]);
        expect(lines[1]![1]).toEqual(first[1]![1]);
      }
      const one = angleExtensionLines(V, pic.ray0, pic.ray1, radius, 4, 80, -1.2, 1.7);
      expectOnLeg(one[0], pic.ray0, 4, radius);
      expect(one[1]).toBeNull();
    });
  }

  it('a centre off the leg does not throw an axis line through the part', () => {
    const pic = arcPicture(A, leg(90), N, 'acute', false, null);
    const lens = legLengthsOnRays(V, pic.ray0, pic.ray1, pic.normal, [[70, 70, 0]]);
    expect(lens[0]).toBe(0);
    expect(lens[1]).toBe(0);
    const onLegs = legLengthsOnRays(V, pic.ray0, pic.ray1, pic.normal, [[80, 0, 0], [0, 30, 0]]);
    expect(onLegs[0]).toBeCloseTo(80, 4);
    expect(onLegs[1]).toBeCloseTo(30, 4);
    const lines = angleExtensionLines(V, pic.ray0, pic.ray1, 25, onLegs[0], onLegs[1], 0.5, 0.5);
    expect(lines[0]).toBeNull();
    expect(lines[1]).toBeNull();
    const past = angleExtensionLines(V, pic.ray0, pic.ray1, 50, onLegs[0], onLegs[1], -0.7, 1.4);
    expect(past[0]).toBeNull();
    expectOnLeg(past[1], pic.ray1, 30, 50);
    expect(norm(sub(past[1]![0], past[1]![1]))).toBeLessThan(40);
  });
});
