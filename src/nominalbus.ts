// Sends CAD faces to the nominal worker in small batches and runs pointer queries there.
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

/** Ask the worker to stop at its next check. The page bar stays up until the call actually returns. */
export function cancelNominal() { if (stopBuf) stopBuf[0] = 1; }

/** Load faces once per model. Batches stay small so the page can paint between them. */
export function loadNominalModel(faces: NominalFaceRef[], key: string, stop?: () => boolean): Promise<void> {
  if (ready && stamp === key) return ready;
  stamp = key;
  clearNominalIndex();
  if (stopBuf) stopBuf[0] = 0;
  const run = (async () => {
    await call({ op: 'arm', stop: stopBuf });
    await call({ op: 'reset' });
    const parts = nominalPayloads(faces);
    for (let i = 0; i < parts.length; i++) {
      if (stop?.()) throw new Error('Cancelled');
      await call({ op: 'add', faces: parts[i] });
      await new Promise((r) => setTimeout(r, 0));
    }
    if (stop?.()) throw new Error('Cancelled');
    await call({ op: 'seal' });
  })();
  ready = run.then(() => undefined, (e) => { if (stamp === key) { stamp = ''; ready = null; } throw e; });
  return ready;
}

export function nominalReady(): Promise<void> | null { return ready; }

export function queryNominal(hitId: number, point: Vec3, want: GeomType | 'auto', edgeTol: number) {
  return call<{ id: number; pick: { fit: any; aux?: any; freeform?: boolean } } | null>({ op: 'query', hitId, point, want, edgeTol });
}
