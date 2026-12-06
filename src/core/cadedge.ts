import type { Vec3 } from './linalg';

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Consecutive pairs of a CAD wire. A jump much longer than the local step is
 * the gap between two edges, not a chord of one edge, and is not drawn.
 */
export function edgeSegments(loop: Vec3[]): Float32Array {
  if (loop.length < 2) return new Float32Array(0);
  const steps: number[] = [];
  for (let i = 1; i < loop.length; i++) steps.push(dist(loop[i - 1], loop[i]));
  const sorted = steps.slice().sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1] || 1;
  const limit = Math.max(med * 8, 1e-4);
  const out: number[] = [];
  const push = (a: Vec3, b: Vec3) => { if (dist(a, b) <= limit) out.push(a[0], a[1], a[2], b[0], b[1], b[2]); };
  for (let i = 1; i < loop.length; i++) push(loop[i - 1], loop[i]);
  if (loop.length > 2) push(loop[loop.length - 1], loop[0]);
  return new Float32Array(out);
}
