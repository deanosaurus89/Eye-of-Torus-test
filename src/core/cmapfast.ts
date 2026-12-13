// Closest signed distance from scan vertices to a CAD mesh. One bounds tree per mesh, then a
// zero-allocation direct traversal of its flat node buffer with exact previous-triangle seeding.
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { CENTER, MeshBVH, type SerializedBVH } from 'three-mesh-bvh';

export interface CadMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

const UINT32_PER_NODE = 8;
const IS_LEAFNODE_FLAG = 0xffff;

const pTmp = new Vector3();
const tgtTmp: { point: Vector3; distance: number; faceIndex: number } = { point: new Vector3(), distance: 0, faceIndex: 0 };
const boxTmp = new Box3();

// Reusable traversal stack (max BVH depth is 40, so 128 entries cannot overflow).
const stackNode = new Int32Array(128);
const stackDist = new Float32Array(128);

// Scratch output for closestPointOnTriSq to stay zero-allocation.
let triQx = 0, triQy = 0, triQz = 0;

/**
 * Exact squared distance from point (px, py, pz) to triangle (ia, ib, ic).
 * Writes closest point into module scratch (triQx, triQy, triQz).
 */
function closestPointOnTriSq(
  px: number, py: number, pz: number,
  pos: Float32Array, ia: number, ib: number, ic: number,
): number {
  const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
  const ax = pos[a3], ay = pos[a3 + 1], az = pos[a3 + 2];
  const bx = pos[b3], by = pos[b3 + 1], bz = pos[b3 + 2];
  const cx = pos[c3], cy = pos[c3 + 1], cz = pos[c3 + 2];

  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    triQx = ax; triQy = ay; triQz = az;
    return apx * apx + apy * apy + apz * apz;
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    triQx = bx; triQy = by; triQz = bz;
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    triQx = ax + abx * v; triQy = ay + aby * v; triQz = az + abz * v;
    const dx = px - triQx, dy = py - triQy, dz = pz - triQz;
    return dx * dx + dy * dy + dz * dz;
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    triQx = cx; triQy = cy; triQz = cz;
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    triQx = ax + acx * w; triQy = ay + acy * w; triQz = az + acz * w;
    const dx = px - triQx, dy = py - triQy, dz = pz - triQz;
    return dx * dx + dy * dy + dz * dz;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    triQx = bx + (cx - bx) * w; triQy = by + (cy - by) * w; triQz = bz + (cz - bz) * w;
    const dx = px - triQx, dy = py - triQy, dz = pz - triQz;
    return dx * dx + dy * dy + dz * dz;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  triQx = ax + abx * v + acx * w;
  triQy = ay + aby * v + acy * w;
  triQz = az + abz * v + acz * w;
  const dx = px - triQx, dy = py - triQy, dz = pz - triQz;
  return dx * dx + dy * dy + dz * dz;
}

/** Squared distance from point (px, py, pz) to node AABB at `f32[n..n+5]`. */
function distSqPointBox(f32: Float32Array, n: number, px: number, py: number, pz: number): number {
  let d2 = 0;
  let v = f32[n];
  if (px < v) { const d = v - px; d2 += d * d; }
  else { v = f32[n + 3]; if (px > v) { const d = px - v; d2 += d * d; } }
  v = f32[n + 1];
  if (py < v) { const d = v - py; d2 += d * d; }
  else { v = f32[n + 4]; if (py > v) { const d = py - v; d2 += d * d; } }
  v = f32[n + 2];
  if (pz < v) { const d = v - pz; d2 += d * d; }
  else { v = f32[n + 5]; if (pz > v) { const d = pz - v; d2 += d * d; } }
  return d2;
}

/** Sign (+1 or -1) of (p - q) dot cross(b - a, c - a). Normalization is unnecessary for the sign. */
function triSideSign(
  px: number, py: number, pz: number,
  qx: number, qy: number, qz: number,
  pos: Float32Array, ia: number, ib: number, ic: number,
): number {
  const a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
  const ax = pos[a3], ay = pos[a3 + 1], az = pos[a3 + 2];
  const ux = pos[b3] - ax, uy = pos[b3 + 1] - ay, uz = pos[b3 + 2] - az;
  const vx = pos[c3] - ax, vy = pos[c3 + 1] - ay, vz = pos[c3 + 2] - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const s = (px - qx) * nx + (py - qy) * ny + (pz - qz) * nz;
  return s < 0 ? -1 : 1;
}

function makeGeo(mesh: CadMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  g.setIndex(new BufferAttribute(mesh.indices, 1));
  return g;
}

/** Build the triangle index once. Reuse it for every alignment of the same CAD mesh. */
export function buildCadBvh(mesh: CadMesh): MeshBVH {
  const g = makeGeo(mesh);
  return new MeshBVH(g, { indirect: true, strategy: CENTER, setBoundingBox: true });
}

/** Serialize a built CAD BVH so worker threads can deserialize it in ~1 ms instead of rebuilding. */
export function serializeCadBvh(bvh: MeshBVH, cloneBuffers = false): SerializedBVH {
  return MeshBVH.serialize(bvh, { cloneBuffers });
}

/**
 * Clone a SerializedBVH for zero-copy transfer to another worker thread.
 * Preserves all metadata (especially `version`, which `MeshBVH.deserialize` checks so it does not
 * corrupt v1 node offsets with legacy v0 fixup).
 */
export function cloneSerializedCadBvh(data: SerializedBVH): { copy: SerializedBVH; transfer: Transferable[] } {
  const roots = data.roots.map((buf) => buf.slice(0));
  const index = data.index ? data.index.slice() : null;
  const indirectBuffer = data.indirectBuffer ? data.indirectBuffer.slice() : null;
  const transfer: Transferable[] = [...roots];
  if (index?.buffer) transfer.push(index.buffer);
  if (indirectBuffer?.buffer) transfer.push(indirectBuffer.buffer);
  return { copy: { ...data, roots, index, indirectBuffer }, transfer };
}

/** Deserialize a CAD BVH inside a worker thread. */
export function deserializeCadBvh(data: SerializedBVH, mesh: CadMesh): MeshBVH {
  const g = makeGeo(mesh);
  return MeshBVH.deserialize(data, g, { setIndex: false });
}

/**
 * Signed distance of each xyz point. Farther than maxDist stays NaN.
 * Directly traverses `bvh._roots[0]` with zero heap allocations and exact previous-triangle
 * upper-bound seeding, falling back to `bvh.closestPointToPoint` if the internal layout differs.
 */
export function writeBvhDistances(pts: Float32Array, bvh: MeshBVH, mesh: CadMesh, maxDist: number, out: Float32Array, from = 0, to = out.length): void {
  const pos = mesh.positions, ix = mesh.indices;
  const end = Math.min(to, out.length, (pts.length / 3) | 0);
  if (from >= end) return;

  const raw = bvh as unknown as { _roots?: ArrayBuffer[]; _indirectBuffer?: Uint32Array | Uint16Array | null };
  const roots = raw._roots;
  if (roots && roots.length === 1 && roots[0] instanceof ArrayBuffer) {
    const buf = roots[0];
    const f32 = new Float32Array(buf);
    const u32 = new Uint32Array(buf);
    const u16 = new Uint16Array(buf);
    const indirect = raw._indirectBuffer ?? null;
    const maxDist2 = maxDist * maxDist;

    const bx0 = f32[0] - maxDist, by0 = f32[1] - maxDist, bz0 = f32[2] - maxDist;
    const bx1 = f32[3] + maxDist, by1 = f32[4] + maxDist, bz1 = f32[5] + maxDist;

    let prevFace = -1;

    for (let i = from; i < end; i++) {
      const i3 = i * 3;
      const px = pts[i3], py = pts[i3 + 1], pz = pts[i3 + 2];
      if (px < bx0 || px > bx1 || py < by0 || py > by1 || pz < bz0 || pz > bz1) {
        out[i] = Number.NaN;
        continue;
      }

      let bestD2 = maxDist2;
      let bestFace = -1;
      let bestQx = 0, bestQy = 0, bestQz = 0;

      // Exact upper-bound seeding from the previous vertex's closest triangle.
      if (prevFace >= 0) {
        const f3 = prevFace * 3;
        const d2 = closestPointOnTriSq(px, py, pz, pos, ix[f3], ix[f3 + 1], ix[f3 + 2]);
        if (d2 <= bestD2) {
          bestD2 = d2;
          bestFace = prevFace;
          bestQx = triQx; bestQy = triQy; bestQz = triQz;
          if (d2 <= 1e-16) {
            out[i] = 0;
            continue;
          }
        }
      }

      let sp = 1;
      stackNode[0] = 0;
      stackDist[0] = 0;

      while (sp > 0) {
        sp--;
        if (stackDist[sp] > bestD2) continue;
        const n32 = stackNode[sp];
        const n16 = n32 << 1;
        if (u16[n16 + 15] === IS_LEAFNODE_FLAG) {
          const offset = u32[n32 + 6];
          const limit = offset + u16[n16 + 14];
          for (let t = offset; t < limit; t++) {
            const ti = indirect ? indirect[t] : t;
            const f3 = ti * 3;
            const d2 = closestPointOnTriSq(px, py, pz, pos, ix[f3], ix[f3 + 1], ix[f3 + 2]);
            if (d2 < bestD2 || (bestFace < 0 && d2 <= bestD2)) {
              bestD2 = d2;
              bestFace = ti;
              bestQx = triQx; bestQy = triQy; bestQz = triQz;
            }
          }
        } else {
          const left = n32 + UINT32_PER_NODE;
          const right = n32 + u32[n32 + 6] * UINT32_PER_NODE;
          // Defensive bounds/cycle guard so malformed node offsets can never infinite-loop.
          if (right <= n32 || left >= f32.length || right >= f32.length || sp + 2 > stackNode.length) continue;
          const ld = distSqPointBox(f32, left, px, py, pz);
          const rd = distSqPointBox(f32, right, px, py, pz);
          // Push farther child first so closer child is visited first (tightens bestD2 immediately).
          if (ld <= rd) {
            if (rd <= bestD2) { stackNode[sp] = right; stackDist[sp] = rd; sp++; }
            if (ld <= bestD2) { stackNode[sp] = left; stackDist[sp] = ld; sp++; }
          } else {
            if (ld <= bestD2) { stackNode[sp] = left; stackDist[sp] = ld; sp++; }
            if (rd <= bestD2) { stackNode[sp] = right; stackDist[sp] = rd; sp++; }
          }
        }
      }

      if (bestFace >= 0 && bestD2 <= maxDist2) {
        prevFace = bestFace;
        const f3 = bestFace * 3;
        const sign = triSideSign(px, py, pz, bestQx, bestQy, bestQz, pos, ix[f3], ix[f3 + 1], ix[f3 + 2]);
        out[i] = sign * Math.sqrt(bestD2);
      } else {
        out[i] = Number.NaN;
      }
    }
    return;
  }

  // Fallback path if MeshBVH uses multiple roots or a custom representation.
  bvh.getBoundingBox(boxTmp);
  const bx0 = boxTmp.min.x - maxDist, by0 = boxTmp.min.y - maxDist, bz0 = boxTmp.min.z - maxDist;
  const bx1 = boxTmp.max.x + maxDist, by1 = boxTmp.max.y + maxDist, bz1 = boxTmp.max.z + maxDist;
  for (let i = from; i < end; i++) {
    const i3 = i * 3;
    const px = pts[i3], py = pts[i3 + 1], pz = pts[i3 + 2];
    if (px < bx0 || px > bx1 || py < by0 || py > by1 || pz < bz0 || pz > bz1) { out[i] = Number.NaN; continue; }
    pTmp.set(px, py, pz);
    const hit = bvh.closestPointToPoint(pTmp, tgtTmp, 0, maxDist);
    if (!hit || hit.distance > maxDist) { out[i] = Number.NaN; continue; }
    const f3 = hit.faceIndex * 3;
    const sign = triSideSign(px, py, pz, hit.point.x, hit.point.y, hit.point.z, pos, ix[f3], ix[f3 + 1], ix[f3 + 2]);
    out[i] = sign * hit.distance;
  }
}
