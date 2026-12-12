// Sends CAD faces to the nominal worker in one zero-copy packed transfer and runs pointer queries there.
import { clearNominalIndex, type NominalFaceRef } from './core/cadnominal';
import type { CadAnalytic } from './cad/analytic';
import type { GeomType } from './core/fit';
import type { Vec3 } from './core/linalg';

type Pending = { res: (v: any) => void; rej: (e: Error) => void };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();
let stamp = '';
let ready: Promise<void> | null = null;
let stopBuf: Int32Array | null = null;

function bus(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./nominalworker.ts', import.meta.url), { type: 'module' });
  try { stopBuf = new Int32Array(new SharedArrayBuffer(4)); } catch { stopBuf = null; }
  worker.onmessage = (e) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.result);
  };
  return worker;
}

function call<T>(req: object, transfer?: Transferable[]): Promise<T> {
  const id = ++seq;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    bus().postMessage({ id, req }, transfer ?? []);
  });
}

/** One post per batch. A face with thousands of edges is split so the clone stays short. Loops stay on the page. */
export function nominalPayloads(faces: NominalFaceRef[], maxEdges = 800): NominalFaceRef[][] {
  const out: NominalFaceRef[][] = [];
  let batch: NominalFaceRef[] = [];
  let n = 0;
  const flush = () => { if (batch.length) { out.push(batch); batch = []; n = 0; } };
  const slim = (geom: CadAnalytic, edges: CadAnalytic['edges']): CadAnalytic => {
    const g = { ...geom, edges };
    delete g.loops;
    delete g.uv;
    return g;
  };
  for (const f of faces) {
    const geom = f.geom;
    const edges = geom?.edges ?? [];
    if (!geom || edges.length <= maxEdges) {
      if (n + edges.length > maxEdges && batch.length) flush();
      batch.push(geom ? { id: f.id, geom: slim(geom, edges) } : { id: f.id, geom: null });
      n += edges.length;
      if (n >= maxEdges) flush();
      continue;
    }
    flush();
    for (let i = 0; i < edges.length; i += maxEdges) {
      out.push([{ id: f.id, geom: slim(geom, edges.slice(i, i + maxEdges)) }]);
    }
  }
  flush();
  return out;
}

/** Pack all line and circle edges across every face into 3 flat typed arrays for one zero-copy transfer. */
function packNominalModel(faces: NominalFaceRef[]) {
  let edgeCount = 0;
  const slimFaces: NominalFaceRef[] = new Array(faces.length);
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const g = f.geom;
    if (!g) { slimFaces[i] = { id: f.id, geom: null }; continue; }
    const copy: CadAnalytic = { ...g, edges: [] };
    delete copy.loops;
    delete copy.uv;
    slimFaces[i] = { id: f.id, geom: copy };
    const es = g.edges ?? [];
    for (let j = 0; j < es.length; j++) {
      const e = es[j];
      if ((e.kind === 'line' && e.a && e.b) || (e.kind === 'circle' && e.center && e.normal && e.radius != null)) edgeCount++;
    }
  }
  const edgeFaceIdx = new Int32Array(edgeCount);
  const edgeKinds = new Uint8Array(edgeCount);
  const edgeData = new Float64Array(edgeCount * 13);
  let k = 0;
  for (let i = 0; i < faces.length; i++) {
    const es = faces[i].geom?.edges;
    if (!es) continue;
    for (let j = 0; j < es.length; j++) {
      const e = es[j];
      const o = k * 13;
      if (e.kind === 'line' && e.a && e.b) {
        edgeFaceIdx[k] = i;
        edgeKinds[k] = 1;
        edgeData[o] = e.a[0]; edgeData[o + 1] = e.a[1]; edgeData[o + 2] = e.a[2];
        edgeData[o + 3] = e.b[0]; edgeData[o + 4] = e.b[1]; edgeData[o + 5] = e.b[2];
        const m = e.mid;
        edgeData[o + 6] = m ? m[0] : (e.a[0] + e.b[0]) * 0.5;
        edgeData[o + 7] = m ? m[1] : (e.a[1] + e.b[1]) * 0.5;
        edgeData[o + 8] = m ? m[2] : (e.a[2] + e.b[2]) * 0.5;
        edgeData[o + 9] = e.length ?? 0;
        k++;
      } else if (e.kind === 'circle' && e.center && e.normal && e.radius != null) {
        edgeFaceIdx[k] = i;
        edgeKinds[k] = 2;
        edgeData[o] = e.center[0]; edgeData[o + 1] = e.center[1]; edgeData[o + 2] = e.center[2];
        edgeData[o + 3] = e.normal[0]; edgeData[o + 4] = e.normal[1]; edgeData[o + 5] = e.normal[2];
        const m = e.mid;
        edgeData[o + 6] = m ? m[0] : e.center[0];
        edgeData[o + 7] = m ? m[1] : e.center[1];
        edgeData[o + 8] = m ? m[2] : e.center[2];
        edgeData[o + 9] = e.length ?? 0;
        edgeData[o + 10] = e.radius;
        edgeData[o + 11] = e.ang0 != null ? e.ang0 : Number.NaN;
        edgeData[o + 12] = e.sweep != null ? e.sweep : Number.NaN;
        k++;
      }
    }
  }
  return { slimFaces, edgeFaceIdx, edgeKinds, edgeData };
}

/** Ask the worker to stop at its next check. The page bar stays up until the call actually returns. */
export function cancelNominal() { if (stopBuf) stopBuf[0] = 1; }

/** Reset cached model state (called when CAD is cleared). */
export function resetNominalModel() {
  stamp = '';
  ready = null;
  clearNominalIndex();
  if (worker) void call({ op: 'reset' }).catch(() => {});
}

/**
 * Load faces once per model using a single zero-copy typed-array transfer.
 * Model-scoped: hover changes never cancel or restart an in-flight model load.
 */
export function loadNominalModel(faces: NominalFaceRef[], key: string, stop?: () => boolean): Promise<void> {
  if (ready && stamp === key) return ready;
  stamp = key;
  clearNominalIndex();
  if (stopBuf) stopBuf[0] = 0;
  const run = (async () => {
    await call({ op: 'arm', stop: stopBuf });
    if (stop?.()) throw new Error('Cancelled');
    const packed = packNominalModel(faces);
    if (stop?.()) throw new Error('Cancelled');
    await call(
      {
        op: 'loadPacked',
        faces: packed.slimFaces,
        edgeFaceIdx: packed.edgeFaceIdx,
        edgeKinds: packed.edgeKinds,
        edgeData: packed.edgeData,
      },
      [packed.edgeFaceIdx.buffer, packed.edgeKinds.buffer, packed.edgeData.buffer],
    );
  })();
  ready = run.then(() => undefined, (e) => { if (stamp === key) { stamp = ''; ready = null; } throw e; });
  return ready;
}

export function nominalReady(): Promise<void> | null { return ready; }

export function queryNominal(hitId: number, point: Vec3, want: GeomType | 'auto', edgeTol: number) {
  if (stopBuf) stopBuf[0] = 0;
  return call<{ id: number; pick: { fit: any; aux?: any; freeform?: boolean } } | null>({ op: 'query', hitId, point, want, edgeTol });
}
