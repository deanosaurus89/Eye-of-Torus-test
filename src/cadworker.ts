// CAD worker. OpenCascade (glue + wasm) is loaded from this app on the first CAD import, trim, retess or export.
import * as C from './cad/occcore';
import type { TrimOp } from './cad/occcore';
import type { TessTol } from './cad/tesspolicy';

export type CadReq =
  | { op: 'load'; bytes: Uint8Array; name: string; tol?: Partial<TessTol> }
  | { op: 'retess'; tol: TessTol }
  | { op: 'apply'; ops: TrimOp[] }
  | { op: 'export'; fmt: 'step' | 'iges'; faces: number[] };

let oc: any = null, orig: any[] = [], shape: any = null, diag = 100;
const cache = new Map<number, { key: string; shape: any; area: number }>();
const OC_FAIL = 'OpenCascade could not be loaded. Reload the page and try the CAD import again.';
async function getOC() {
  if (oc) return oc;
  try {
    const [{ default: mainJS }, { default: wasmUrl }] = await Promise.all([
      import('opencascade.js/dist/opencascade.full.js' as any),
      import('opencascade.js/dist/opencascade.full.wasm?url' as any),
    ]);
    oc = await new mainJS({ locateFile: (p: string) => (p.endsWith('.wasm') ? wasmUrl : p) });
  } catch {
    oc = null;
    throw new Error(OC_FAIL);
  }
  return oc;
}
const post = (m: any, tr: Transferable[] = []) => (self as any).postMessage(m, tr);
self.onmessage = async (e: MessageEvent<{ id: number; req: CadReq }>) => {
  const { id, req } = e.data; const prog = (text: string, info: { frac?: number; step?: number; steps?: number } = {}) => post({ id, progress: { text, ...info } });
  try {
    let r: any; const tr: Transferable[] = [];
    if (req.op === 'load') {
      const steps = 4;
      const t0 = performance.now(); const first = !oc; if (first) prog('Loading OpenCascade …', { step: 1, steps });
      const o = await getOC(); const tInit = performance.now() - t0;
      prog('Reading file …', { step: 2, steps });
      const readStage = { readFile: 0, transfer: 0 };
      const sh0 = C.readCAD(o, req.bytes, req.name, readStage);
      const tRead = performance.now() - t0 - tInit;
      prog('Joining faces …', { step: 3, steps, frac: 0 });
      const healed = C.healCadShape(o, sh0);
      const tHeal = performance.now() - t0 - tInit - tRead;
      shape = healed.shape; orig = C.faces(o, shape); cache.clear(); diag = C.bboxDiag(o, shape);
      prog(`Tessellating ${orig.length} faces …`, { step: 4, steps, frac: 0 });
      let lastP = 0;
      const loaded = C.loadDisplayFaces(o, shape, (i, n) => { if (performance.now() - lastP > 200) { lastP = performance.now(); prog(`Tessellating face ${i + 1}/${n}`, { step: 4, steps, frac: i / Math.max(1, n) }); } }, req.tol);
      diag = loaded.diag;
      for (const f of loaded.faces) {
        tr.push(f.tess.positions.buffer, f.tess.indices.buffer, f.tess.normals.buffer);
        if (f.fitCloud) tr.push(f.fitCloud.positions.buffer, f.fitCloud.normals.buffer);
      }
      r = { faces: loaded.faces, diag, defl: loaded.defl, ms: { init: tInit, read: tRead, readFile: readStage.readFile, transfer: readStage.transfer, heal: tHeal, tessellate: loaded.ms.tessellate, post: loaded.ms.post, facesBefore: healed.facesBefore, facesAfter: healed.facesAfter, joinError: healed.joinError }, firstLoad: first };
    } else if (req.op === 'retess') {
      if (!shape || !oc) throw new Error('No CAD model loaded');
      const meshes = C.remeshDisplay(oc, shape, req.tol);
      for (const t of meshes) tr.push(t.positions.buffer, t.indices.buffer, t.normals.buffer);
      r = { meshes, tol: req.tol };
    } else if (req.op === 'apply') {
      // je Fläche nur neu rechnen, wenn sich ihre Operationskette geändert hat
      const o = oc; const changed: any[] = []; const errors: (string | null)[] = req.ops.map(() => null);
      const touched = new Set<number>(); req.ops.forEach((op) => op.faces.forEach((i) => touched.add(i))); for (const i of cache.keys()) touched.add(i);
      let n = 0; const todo = touched.size; let seen = 0;
      for (const i of touched) { seen++;
        const chain = req.ops.map((op, k) => ({ op, k })).filter((x) => x.op.faces.includes(i)); const key = JSON.stringify(chain.map((x) => x.op));
        if (cache.get(i)?.key === key) continue;
        prog(`Trimming face ${i + 1} (${++n}) …`, { frac: (seen - 1) / todo });
        let sh = orig[i];
        for (const { op, k } of chain) { try { sh = C.applyOne(o, sh, op, orig); } catch (err: any) { errors[k] = String(err?.message ?? err); } }
        if (!chain.length) { cache.delete(i); changed.push({ id: i, reset: true }); continue; }
        const d = C.displayDeflection(diag); const t = C.tessellate(o, sh, d.linear, false, d.angular); tr.push(t.positions.buffer, t.indices.buffer, t.normals.buffer);
        const a = C.area(o, sh); cache.set(i, { key, shape: sh, area: a });
        changed.push({ id: i, tess: t, area: a, pieces: C.faces(o, sh).length });
      }
      r = { changed, errors };
    } else {
      const o = oc; const list = req.faces.map((i) => cache.get(i)?.shape ?? orig[i]);
      prog(`Writing ${req.fmt === 'step' ? 'STEP' : 'IGES'} …`, { step: 1, steps: 2 }); const bytes = C.writeCAD(o, list, req.fmt);
      prog('Check: reading the file back …', { step: 2, steps: 2 });
      // Prüfung: wieder einlesen, Fläche und Gültigkeit vergleichen
      const back = C.readCAD(o, bytes, req.fmt === 'step' ? 'x.stp' : 'x.igs');
      const want = list.reduce((s, x) => s + C.area(o, x), 0), got = C.area(o, back);
      r = { bytes, check: { faces: C.faces(o, back).length, area: got, expected: want, valid: C.isValid(o, back) } }; tr.push(bytes.buffer);
    }
    post({ id, result: r }, tr);
  } catch (err: any) { post({ id, error: String(err?.message ?? err) }); }
};
