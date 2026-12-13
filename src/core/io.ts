import { MAX_UNCOMPRESSED_BYTES, safeGunzip } from './inflate';
// Import von Polygonmodellen: STL (ASCII/binär, including a Scaniverse point STL), PLY (ASCII/binär LE), OBJ, XYZ/TXT/CSV point files.
import { MeshData, computeNormals, weld } from './mesh';
import { nameForFormat, sniffImport } from './importkind';

const dec = new TextDecoder();

export function parseSTL(buf: ArrayBuffer, name = 'STL'): MeshData {
  const dv = new DataView(buf);
  let binary = false;
  if (buf.byteLength >= 84) {
    const n = dv.getUint32(80, true);
    binary = 84 + 50 * n === buf.byteLength;
  }
  let tri: Float32Array;
  if (binary) {
    const n = dv.getUint32(80, true);
    tri = new Float32Array(9 * n);
    for (let i = 0; i < n; i++) {
      const o = 84 + 50 * i + 12;
      const d = 9 * i;
      tri[d] = dv.getFloat32(o, true);
      tri[d + 1] = dv.getFloat32(o + 4, true);
      tri[d + 2] = dv.getFloat32(o + 8, true);
      tri[d + 3] = dv.getFloat32(o + 12, true);
      tri[d + 4] = dv.getFloat32(o + 16, true);
      tri[d + 5] = dv.getFloat32(o + 20, true);
      tri[d + 6] = dv.getFloat32(o + 24, true);
      tri[d + 7] = dv.getFloat32(o + 28, true);
      tri[d + 8] = dv.getFloat32(o + 32, true);
    }
  } else {
    const txt = dec.decode(buf);
    const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
    const out: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(txt))) out.push(+m[1], +m[2], +m[3]);
    if (out.length === 0) throw new Error('STL contains no triangles');
    tri = new Float32Array(out);
  }
  const asPoints = stlLooksLikePoints(tri) ? stlPointCloud(tri) : null;
  if (asPoints) return { name, positions: asPoints, indices: new Uint32Array(0) };
  const w = weld(tri);
  const mesh: MeshData = { name, positions: w.positions, indices: w.indices };
  computeNormals(mesh);
  return mesh;
}

/** A real mesh is not a point cloud. Sample first; only a mostly degenerate sample pays for a full pass. */
function stlLooksLikePoints(tri: Float32Array): boolean {
  const n = tri.length / 9;
  if (n < 1) return false;
  const sample = Math.min(n, 2000);
  const step = Math.max(1, Math.floor(n / sample));
  let seen = 0, deg = 0;
  for (let t = 0; t < n && seen < sample; t += step) {
    const i = t * 9;
    const ax = tri[i + 3] - tri[i], ay = tri[i + 4] - tri[i + 1], az = tri[i + 5] - tri[i + 2];
    const bx = tri[i + 6] - tri[i], by = tri[i + 7] - tri[i + 1], bz = tri[i + 8] - tri[i + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    if (cx * cx + cy * cy + cz * cz < 1e-16) deg++;
    seen++;
  }
  return seen > 0 && deg / seen >= 0.5;
}

/** Scaniverse point STL: each “triangle” is one point, stored three times (area 0). */
function stlPointCloud(tri: Float32Array): Float32Array | null {
  const n = tri.length / 9;
  if (n < 1) return null;
  let deg = 0;
  const pos = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const i = t * 9;
    const ax = tri[i + 3] - tri[i], ay = tri[i + 4] - tri[i + 1], az = tri[i + 5] - tri[i + 2];
    const bx = tri[i + 6] - tri[i], by = tri[i + 7] - tri[i + 1], bz = tri[i + 8] - tri[i + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    if (cx * cx + cy * cy + cz * cz < 1e-16) deg++;
    pos[t * 3] = tri[i]; pos[t * 3 + 1] = tri[i + 1]; pos[t * 3 + 2] = tri[i + 2];
  }
  return deg / n >= 0.9 ? pos : null;
}

export function parseOBJ(buf: ArrayBuffer, name = 'OBJ'): MeshData {
  const pos: number[] = [], idx: number[] = [];
  for (const line of dec.decode(buf).split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') pos.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'f') {
      const nv = pos.length / 3;
      const f = p.slice(1).map((s) => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? nv + i : i - 1; });
      for (let i = 1; i < f.length - 1; i++) idx.push(f[0], f[i], f[i + 1]);
    }
  }
  const mesh: MeshData = { name, positions: new Float32Array(pos), indices: new Uint32Array(idx) };
  if (idx.length) computeNormals(mesh);
  return mesh;
}

export function parseXYZ(buf: ArrayBuffer, name = 'Punktwolke'): MeshData {
  const pos: number[] = [];
  for (const line of dec.decode(buf).split(/\r?\n/)) {
    const p = line.replace(/[,;]/g, ' ').trim().split(/\s+/);
    if (p.length < 3) continue;
    const x = +p[0], y = +p[1], z = +p[2];
    if (isFinite(x) && isFinite(y) && isFinite(z)) pos.push(x, y, z);
  }
  return { name, positions: new Float32Array(pos), indices: new Uint32Array(0) };
}

const PLY_T: Record<string, [string, number]> = {
  char: ['Int8', 1], uchar: ['Uint8', 1], int8: ['Int8', 1], uint8: ['Uint8', 1],
  short: ['Int16', 2], ushort: ['Uint16', 2], int16: ['Int16', 2], uint16: ['Uint16', 2],
  int: ['Int32', 4], uint: ['Uint32', 4], int32: ['Int32', 4], uint32: ['Uint32', 4],
  float: ['Float32', 4], float32: ['Float32', 4], double: ['Float64', 8], float64: ['Float64', 8],
};

/** Hard ceiling so a forged element count cannot allocate/loop past what the mesh size cap allows. */
const MAX_PLY_ELEMENTS = Math.floor(MAX_UNCOMPRESSED_BYTES / 12);

type PlyEl = { name: string; count: number; props: string[][] };

/** Minimum bytes (binary) or tokens (ascii) for one element record, ignoring list payloads. */
function plyRecordMin(props: string[][], mode: 'binary' | 'ascii'): number {
  let n = 0;
  for (const pr of props) {
    if (pr[0] === 'list') n += mode === 'binary' ? (PLY_T[pr[1]]?.[1] ?? 1) : 1;
    else n += mode === 'binary' ? (PLY_T[pr[0]]?.[1] ?? 1) : 1;
  }
  return Math.max(1, n);
}

function assertPlyCount(e: PlyEl, remain: number, mode: 'binary' | 'ascii'): void {
  if (!Number.isFinite(e.count) || e.count < 0 || e.count !== Math.floor(e.count)) {
    throw new Error('Invalid PLY element count');
  }
  if (e.count > MAX_PLY_ELEMENTS) throw new Error('PLY element count exceeds the size limit');
  const min = plyRecordMin(e.props, mode);
  if (e.count * min > remain) throw new Error('PLY element count does not match the file size');
}

export function parsePLY(buf: ArrayBuffer, name = 'PLY'): MeshData {
  const bytes = new Uint8Array(buf);
  const head = dec.decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const he = head.indexOf('end_header');
  if (he < 0) throw new Error('Invalid PLY file');
  let off = he + 'end_header'.length;
  while (bytes[off] === 13 || bytes[off] === 10) off++;
  let format = 'ascii';
  const els: PlyEl[] = [];
  for (const l of head.slice(0, he).split(/\r?\n/)) {
    const p = l.trim().split(/\s+/);
    if (p[0] === 'format') format = p[1];
    else if (p[0] === 'element') els.push({ name: p[1], count: +p[2], props: [] });
    else if (p[0] === 'property' && els.length) els[els.length - 1].props.push(p.slice(1));
  }
  const pos: number[] = [], idx: number[] = [];
  const pushFace = (f: number[]) => { for (let i = 1; i < f.length - 1; i++) idx.push(f[0], f[i], f[i + 1]); };
  if (format === 'ascii') {
    const tok = dec.decode(bytes.subarray(off)).trim().split(/\s+/).filter(Boolean);
    let t = 0;
    for (const e of els) {
      assertPlyCount(e, tok.length - t, 'ascii');
      for (let r = 0; r < e.count; r++) {
        const row: Record<string, number> = {}; let list: number[] = [];
        for (const pr of e.props) {
          if (pr[0] === 'list') {
            if (t >= tok.length) throw new Error('PLY file ended early');
            const k = +tok[t++];
            if (!Number.isFinite(k) || k < 0 || k > 64 || t + k > tok.length) throw new Error('Invalid PLY face list');
            list = tok.slice(t, t + k).map(Number); t += k;
          } else {
            if (t >= tok.length) throw new Error('PLY file ended early');
            row[pr[1]] = +tok[t++];
          }
        }
        if (e.name === 'vertex') pos.push(row.x, row.y, row.z);
        else if (e.name === 'face') pushFace(list);
      }
    }
  } else if (format === 'binary_little_endian') {
    const dv = new DataView(buf);
    const rd = (t: string, o: number) => {
      const sz = PLY_T[t]?.[1];
      if (sz == null || o + sz > buf.byteLength) throw new Error('PLY file ended early');
      return (dv as any)['get' + PLY_T[t][0]](o, true) as number;
    };
    for (const e of els) {
      assertPlyCount(e, buf.byteLength - off, 'binary');
      for (let r = 0; r < e.count; r++) {
        const row: Record<string, number> = {}; let list: number[] = [];
        for (const pr of e.props) {
          if (pr[0] === 'list') {
            const k = rd(pr[1], off); off += PLY_T[pr[1]][1];
            if (!Number.isFinite(k) || k < 0 || k > 64) throw new Error('Invalid PLY face list');
            const item = PLY_T[pr[2]]?.[1];
            if (item == null || off + k * item > buf.byteLength) throw new Error('PLY file ended early');
            list = []; for (let i = 0; i < k; i++) { list.push(rd(pr[2], off)); off += item; }
          } else { row[pr[1]] = rd(pr[0], off); off += PLY_T[pr[0]][1]; }
        }
        if (e.name === 'vertex') pos.push(row.x, row.y, row.z);
        else if (e.name === 'face') pushFace(list);
      }
    }
  } else throw new Error('PLY format not supported: ' + format);
  const mesh: MeshData = { name, positions: new Float32Array(pos), indices: new Uint32Array(idx) };
  if (idx.length) computeNormals(mesh);
  return mesh;
}

export function parseByName(fileName: string, buf: ArrayBuffer): MeshData {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] === 0x1f && b[1] === 0x8b) { // gzip (z. B. *.stl.gz) – Server liefert die Rohbytes
    const u = safeGunzip(new Uint8Array(buf), 'Mesh');
    buf = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
  } else if (buf.byteLength > MAX_UNCOMPRESSED_BYTES) {
    throw new Error(`This mesh is larger than ${MAX_UNCOMPRESSED_BYTES / 1048576} MB. Export a coarser mesh or a smaller region.`);
  }
  const bytes = new Uint8Array(buf);
  const hit = sniffImport(fileName, bytes);
  if (hit.kind === 'reject') throw new Error(hit.reason);
  if (hit.kind === 'reference') throw new Error('STEP and IGES are a CAD reference, not a measured mesh.');
  const named = nameForFormat(fileName, hit.format);
  const name = named.replace(/\.[^.]+$/, '') || named;
  if (hit.format === 'stl') return parseSTL(buf, name);
  if (hit.format === 'ply') return parsePLY(buf, name);
  if (hit.format === 'obj') return parseOBJ(buf, name);
  return parseXYZ(buf, name);
}

/** Binäres STL schreiben (für Tests/Beispieldaten). */
export function writeSTL(positions: Float32Array, indices: Uint32Array): ArrayBuffer {
  const nt = indices.length / 3;
  const buf = new ArrayBuffer(84 + 50 * nt), dv = new DataView(buf);
  dv.setUint32(80, nt, true);
  for (let t = 0; t < nt; t++) {
    const o = 84 + 50 * t + 12;
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) dv.setFloat32(o + 12 * k + 4 * c, positions[3 * indices[3 * t + k] + c], true);
  }
  return buf;
}
