// Builds the pick tree off the main thread. The live geometry stays put; only copies travel here.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

self.onmessage = (ev: MessageEvent) => {
  const d = ev.data as { gen: number; positions: Float32Array; indices: Uint32Array };
  try {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(d.positions, 3));
    geo.setIndex(new BufferAttribute(d.indices, 1));
    const bvh = new MeshBVH(geo, { indirect: true });
    const data = MeshBVH.serialize(bvh, { cloneBuffers: true });
    const transfer: Transferable[] = [...data.roots];
    if (data.index?.buffer) transfer.push(data.index.buffer);
    if (data.indirectBuffer?.buffer) transfer.push(data.indirectBuffer.buffer);
    (self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }).postMessage({ gen: d.gen, data }, transfer);
  } catch (err: unknown) {
    (self as unknown as { postMessage: (m: unknown) => void }).postMessage({ gen: d.gen, error: String((err as { message?: string })?.message ?? err) });
  }
};
