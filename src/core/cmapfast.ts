// Closest signed distance from scan vertices to a CAD mesh. One bounds tree per mesh, then a
// pruned query per vertex. The grid in colormap.ts stays for small cases and tests.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh/src/core/MeshBVH.js';

export interface CadMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

const p = new Vector3();
const tgt: { point: Vector3; distance: number; faceIndex: number } = { point: new Vector3(), distance: 0, faceIndex: 0 };
const nrm: [number, number, number] = [0, 0, 0];

function faceNormal(pos: Float32Array, ia: number, ib: number, ic: number) {
  const ax = pos[3 * ia], ay = pos[3 * ia + 1], az = pos[3 * ia + 2];
  const bx = pos[3 * ib], by = pos[3 * ib + 1], bz = pos[3 * ib + 2];
  const cx = pos[3 * ic], cy = pos[3 * ic + 1], cz = pos[3 * ic + 2];
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = cx - ax, vy = cy - ay, vz = cz - az;
  nrm[0] = uy * vz - uz * vy; nrm[1] = uz * vx - ux * vz; nrm[2] = ux * vy - uy * vx;
  const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
  nrm[0] /= l; nrm[1] /= l; nrm[2] /= l;
}

/** Build the triangle index once. Reuse it for every alignment of the same CAD mesh. */
export function buildCadBvh(mesh: CadMesh): MeshBVH {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  g.setIndex(new BufferAttribute(mesh.indices, 1));
  return new MeshBVH(g, { indirect: true });
}

/**
 * Signed distance of each xyz point. Farther than maxDist stays NaN.
 * `from`/`to` let the caller yield between chunks so the UI keeps painting the previous colours.
 */
export function writeBvhDistances(pts: Float32Array, bvh: MeshBVH, mesh: CadMesh, maxDist: number, out: Float32Array, from = 0, to = out.length): void {
  const pos = mesh.positions, ix = mesh.indices;
  const end = Math.min(to, out.length, pts.length / 3);
  for (let i = from; i < end; i++) {
    p.set(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]);
    const hit = bvh.closestPointToPoint(p, tgt, 0, maxDist);
    if (!hit || hit.distance > maxDist) { out[i] = Number.NaN; continue; }
    const f = hit.faceIndex;
    faceNormal(pos, ix[3 * f], ix[3 * f + 1], ix[3 * f + 2]);
    const s = (p.x - hit.point.x) * nrm[0] + (p.y - hit.point.y) * nrm[1] + (p.z - hit.point.z) * nrm[2];
    out[i] = (s < 0 ? -1 : 1) * hit.distance;
  }
}
