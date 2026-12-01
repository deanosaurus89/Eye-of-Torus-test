// From points: the click lands on a mesh vertex, and extra vertices still fit.
import { describe, expect, it } from 'vitest';
import { anchorFit } from '../src/core/fit';
import { nearestTriangleVertex } from '../src/core/vertsnap';
import type { Vec3 } from '../src/core/linalg';

const positions = new Float32Array([
  0, 0, 0,
  10, 0, 0,
  0, 8, 0,
  2, 3, 6,
]);
const indices = new Uint32Array([0, 1, 2, 0, 1, 3]);

describe('vertex snap', () => {
  it('snaps a click inside a triangle to the nearest vertex', () => {
    const hit: Vec3 = [1, 0.2, 0];
    const s = nearestTriangleVertex(positions, indices, 0, hit);
    expect(s).not.toBeNull();
    expect(s!.index).toBe(0);
    expect([...s!.point]).toEqual([0, 0, 0]);
    const far: Vec3 = [9, 0.4, 0];
    expect(nearestTriangleVertex(positions, indices, 0, far)!.index).toBe(1);
    expect(nearestTriangleVertex(positions, indices, 5, hit)).toBeNull();
  });

  it('fits a plane from 3 vertices and keeps the plane when a fourth is added', () => {
    const a: Vec3 = [0, 0, 0], b: Vec3 = [10, 0, 0], c: Vec3 = [0, 8, 0], d: Vec3 = [4, 3, 0.2];
    const n: Vec3 = [0, 0, 1];
    const three = anchorFit('Ebene', [a, b, c], [n, n, n]);
    expect(three.type).toBe('Ebene');
    expect(Math.abs(three.normal[2])).toBeGreaterThan(0.99);
    const four = anchorFit('Ebene', [a, b, c, d], [n, n, n, n]);
    expect(four.type).toBe('Ebene');
    expect(four.n).toBe(4);
    const circle = anchorFit('Kreis', [a, b, c], [n, n, n]);
    expect(circle.type).toBe('Kreis');
    expect(circle.radius).toBeGreaterThan(1);
    const sphere = anchorFit('Kugel', [a, b, c, [2, 3, 6]], [n, n, n, n]);
    expect(sphere.type).toBe('Kugel');
    expect(sphere.radius).toBeGreaterThan(1);
  });
});
