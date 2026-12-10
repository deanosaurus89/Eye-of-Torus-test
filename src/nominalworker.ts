// Nominal queries for a loaded CAD model. The edge grid is built here, once, off the page thread.
import { clearNominalIndex, indexNominalFaces, nominalAtPointer, setNominalStop, type NominalFaceRef } from './core/cadnominal';
import type { GeomType } from './core/fit';
import type { Vec3 } from './core/linalg';

let faces: NominalFaceRef[] = [];
let stopFlag: Int32Array | null = null;

function stopped() { return !!(stopFlag && stopFlag[0]); }

self.onmessage = (e: MessageEvent<{ id: number; req: { op: string; faces?: NominalFaceRef[]; hitId?: number; point?: Vec3; want?: GeomType | 'auto'; edgeTol?: number; stop?: Int32Array } }>) => {
  const { id, req } = e.data;
  const post = (msg: object) => (self as any).postMessage({ id, ...msg });
  try {
    if (req.op === 'arm') {
      stopFlag = req.stop ?? null;
      setNominalStop(stopped);
      post({ result: { ok: true } });
      return;
    }
    if (req.op === 'reset') {
      faces = [];
      clearNominalIndex();
      post({ result: { ok: true } });
      return;
    }
    if (req.op === 'add') {
      for (const f of req.faces ?? []) {
        const prev = faces.find((x) => x.id === f.id);
        if (prev?.geom && f.geom?.edges?.length) prev.geom.edges.push(...f.geom.edges);
        else faces.push(f);
      }
      post({ result: { n: faces.length } });
      return;
    }
    if (req.op === 'seal') {
      if (stopped()) { post({ result: null }); return; }
      indexNominalFaces(faces);
      post({ result: stopped() ? null : { n: faces.length } });
      return;
    }
    if (req.op === 'query') {
      if (stopped()) { post({ result: null }); return; }
      const pick = nominalAtPointer(faces, req.hitId ?? -1, req.point ?? [0, 0, 0], req.want ?? 'auto', req.edgeTol ?? 4);
      post({ result: stopped() ? null : pick });
      return;
    }
    post({ error: 'Unknown nominal request' });
  } catch (err: any) {
    post({ error: String(err?.message ?? err) });
  }
};
