// Nominal queries for a loaded CAD model. The edge grid is built here, once, off the page thread.
import { clearNominalIndex, indexNominalFaces, nominalAtPointer, setNominalStop, type NominalFaceRef } from './core/cadnominal';
import type { CadCurve } from './cad/analytic';
import type { GeomType } from './core/fit';
import type { Vec3 } from './core/linalg';

let faces: NominalFaceRef[] = [];
const faceById = new Map<number, NominalFaceRef>();
let stopFlag: Int32Array | null = null;

function stopped() { return !!(stopFlag && stopFlag[0]); }

/** Reconstruct face edges from compact transferred typed arrays in one pass. */
function unpackEdges(
  baseFaces: NominalFaceRef[],
  edgeFaceIdx: Int32Array,
  edgeKinds: Uint8Array,
  edgeData: Float64Array,
) {
  faces = baseFaces;
  faceById.clear();
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    if (f.geom && !f.geom.edges) f.geom.edges = [];
    faceById.set(f.id, f);
  }
  const n = edgeKinds.length;
  for (let i = 0; i < n; i++) {
    const f = faces[edgeFaceIdx[i]];
    if (!f?.geom) continue;
    const o = i * 13;
    const kind = edgeKinds[i];
    if (kind === 1) {
      // line: a(0..2), b(3..5), mid(6..8), length(9)
      const curve: CadCurve = {
        kind: 'line',
        a: [edgeData[o], edgeData[o + 1], edgeData[o + 2]],
        b: [edgeData[o + 3], edgeData[o + 4], edgeData[o + 5]],
        mid: [edgeData[o + 6], edgeData[o + 7], edgeData[o + 8]],
        length: edgeData[o + 9],
      };
      f.geom.edges.push(curve);
    } else if (kind === 2) {
      // circle: center(0..2), normal(3..5), mid(6..8), length(9), radius(10), ang0(11), sweep(12)
      const curve: CadCurve = {
        kind: 'circle',
        center: [edgeData[o], edgeData[o + 1], edgeData[o + 2]],
        normal: [edgeData[o + 3], edgeData[o + 4], edgeData[o + 5]],
        mid: [edgeData[o + 6], edgeData[o + 7], edgeData[o + 8]],
        length: edgeData[o + 9],
        radius: edgeData[o + 10],
      };
      if (Number.isFinite(edgeData[o + 11])) curve.ang0 = edgeData[o + 11];
      if (Number.isFinite(edgeData[o + 12])) curve.sweep = edgeData[o + 12];
      f.geom.edges.push(curve);
    }
  }
}

self.onmessage = (e: MessageEvent<{
  id: number;
  req: {
    op: string;
    faces?: NominalFaceRef[];
    edgeFaceIdx?: Int32Array;
    edgeKinds?: Uint8Array;
    edgeData?: Float64Array;
    hitId?: number;
    point?: Vec3;
    want?: GeomType | 'auto';
    edgeTol?: number;
    stop?: Int32Array;
  };
}>) => {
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
      faceById.clear();
      clearNominalIndex();
      post({ result: { ok: true } });
      return;
    }
    if (req.op === 'loadPacked') {
      clearNominalIndex();
      unpackEdges(req.faces ?? [], req.edgeFaceIdx ?? new Int32Array(0), req.edgeKinds ?? new Uint8Array(0), req.edgeData ?? new Float64Array(0));
      if (stopped()) { post({ result: null }); return; }
      indexNominalFaces(faces);
      post({ result: stopped() ? null : { n: faces.length } });
      return;
    }
    if (req.op === 'add') {
      for (const f of req.faces ?? []) {
        const prev = faceById.get(f.id);
        if (prev?.geom && f.geom?.edges?.length) prev.geom.edges.push(...f.geom.edges);
        else {
          faces.push(f);
          faceById.set(f.id, f);
        }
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
