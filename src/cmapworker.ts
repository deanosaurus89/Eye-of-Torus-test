// One colour-map query worker. The CAD index is built once, then each message
// measures a slice of scan vertices.
import { buildCadBvh, writeBvhDistances, type CadMesh } from './core/cmapfast';

let bvh: ReturnType<typeof buildCadBvh> | null = null;
let mesh: CadMesh | null = null;

self.onmessage = (e: MessageEvent) => {
  const d = e.data as { id: number; op: string; positions?: Float32Array; indices?: Uint32Array; points?: Float32Array; maxDist?: number; count?: number };
  try {
    if (d.op === 'init' && d.positions && d.indices) {
      mesh = { positions: d.positions, indices: d.indices };
      bvh = buildCadBvh(mesh);
      (self as unknown as { postMessage: (m: unknown) => void }).postMessage({ id: d.id, ok: true });
    } else if (d.op === 'query' && bvh && mesh && d.points && d.maxDist != null) {
      const m = (d as { matrix?: number[] | null }).matrix;
      if (m && m.length === 16) {
        const p = d.points;
        for (let i = 0; i < p.length; i += 3) {
          const x = p[i], y = p[i + 1], z = p[i + 2];
          p[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
          p[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          p[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        }
      }
      const out = new Float32Array(d.points.length / 3);
      writeBvhDistances(d.points, bvh, mesh, d.maxDist, out, 0, out.length);
      (self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }).postMessage({ id: d.id, out }, [out.buffer]);
    }
  } catch (err: unknown) {
    (self as unknown as { postMessage: (m: unknown) => void }).postMessage({ id: d.id, error: String((err as { message?: string })?.message ?? err) });
  }
};
