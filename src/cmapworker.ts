// One colour-map query worker. The CAD BVH is built once and shared (deserialized in ~1 ms)
// across all sibling workers, then each message measures a chunk of scan vertices.
import type { SerializedBVH } from 'three-mesh-bvh';
import { buildCadBvh, deserializeCadBvh, serializeCadBvh, writeBvhDistances, type CadMesh } from './core/cmapfast';

let bvh: ReturnType<typeof buildCadBvh> | null = null;
let mesh: CadMesh | null = null;

self.onmessage = (e: MessageEvent) => {
  const d = e.data as {
    id: number;
    op: string;
    positions?: Float32Array;
    indices?: Uint32Array;
    bvhData?: SerializedBVH;
    points?: Float32Array;
    maxDist?: number;
    matrix?: number[] | null;
    share?: boolean;
  };
  const post = (m: unknown, t?: Transferable[]) => (self as unknown as { postMessage: (msg: unknown, tr?: Transferable[]) => void }).postMessage(m, t ?? []);
  try {
    if (d.op === 'init' && d.positions && d.indices) {
      mesh = { positions: d.positions, indices: d.indices };
      bvh = buildCadBvh(mesh);
      if (d.share) {
        const data = serializeCadBvh(bvh, true);
        const transfer: Transferable[] = [...data.roots];
        if (data.index?.buffer) transfer.push(data.index.buffer);
        if (data.indirectBuffer?.buffer) transfer.push(data.indirectBuffer.buffer);
        post({ id: d.id, ok: true, data }, transfer);
      } else {
        post({ id: d.id, ok: true });
      }
    } else if (d.op === 'initSerialized' && d.positions && d.indices && d.bvhData) {
      mesh = { positions: d.positions, indices: d.indices };
      bvh = deserializeCadBvh(d.bvhData, mesh);
      post({ id: d.id, ok: true });
    } else if (d.op === 'query' && bvh && mesh && d.points && d.maxDist != null) {
      const m = d.matrix;
      if (m && m.length === 16) {
        const p = d.points;
        const m00 = m[0], m10 = m[1], m20 = m[2];
        const m01 = m[4], m11 = m[5], m21 = m[6];
        const m02 = m[8], m12 = m[9], m22 = m[10];
        const m03 = m[12], m13 = m[13], m23 = m[14];
        for (let i = 0; i < p.length; i += 3) {
          const x = p[i], y = p[i + 1], z = p[i + 2];
          p[i] = m00 * x + m01 * y + m02 * z + m03;
          p[i + 1] = m10 * x + m11 * y + m12 * z + m13;
          p[i + 2] = m20 * x + m21 * y + m22 * z + m23;
        }
      }
      const out = new Float32Array((d.points.length / 3) | 0);
      writeBvhDistances(d.points, bvh, mesh, d.maxDist, out, 0, out.length);
      post({ id: d.id, out }, [out.buffer]);
    }
  } catch (err: unknown) {
    post({ id: d.id, error: String((err as { message?: string })?.message ?? err) });
  }
};
