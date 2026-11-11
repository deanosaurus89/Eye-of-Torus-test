// Home → Import on iOS. The Files app hides STL, STEP and point files when `accept` is
// extension-only. Desktop keeps extensions plus generic MIME types. iOS omits `accept`
// and the file is checked after the pick, by extension and by content.

export const IMPORT_ACCEPT = [
  '.stl', '.ply', '.obj', '.xyz', '.txt', '.csv', '.asc', '.gz',
  '.stp', '.step', '.igs', '.iges',
  '.STL', '.PLY', '.OBJ', '.XYZ', '.TXT', '.CSV', '.ASC', '.GZ',
  '.STP', '.STEP', '.IGS', '.IGES',
  'model/stl', 'model/obj', 'model/ply', 'model/iges', 'model/step',
  'application/sla', 'application/step', 'application/iges',
  'application/octet-stream', 'text/plain', 'text/csv',
].join(',');

export function isIOSUserAgent(ua: string, platform = '', maxTouchPoints = 0): boolean {
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports a desktop Macintosh UA and exposes itself by the touch points.
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

/** `null` means the file input must not have an accept attribute. */
export function importAcceptAttribute(ua: string, platform = '', maxTouchPoints = 0): string | null {
  return isIOSUserAgent(ua, platform, maxTouchPoints) ? null : IMPORT_ACCEPT;
}

export type ImportKind = 'mesh' | 'reference';
export type Sniff =
  | { kind: ImportKind; format: 'stl' | 'ply' | 'obj' | 'xyz' | 'csv' | 'step' | 'iges' }
  | { kind: 'reject'; reason: string };

const MESH_EXT = new Set(['stl', 'ply', 'obj', 'xyz', 'txt', 'csv', 'asc']);
const REF_EXT = new Set(['stp', 'step', 'igs', 'iges']);

export function extensionOf(name: string): string {
  const base = name.toLowerCase().replace(/\.gz$/, '');
  const i = base.lastIndexOf('.');
  if (i <= 0) return '';
  return base.slice(i + 1);
}

export function kindFromExtension(name: string): ImportKind | null {
  const ext = extensionOf(name);
  if (REF_EXT.has(ext)) return 'reference';
  if (MESH_EXT.has(ext)) return 'mesh';
  return null;
}

function headText(bytes: Uint8Array, n = 4096): string {
  const m = Math.min(bytes.length, n);
  let s = '';
  for (let i = 0; i < m; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

function isIges(text: string): boolean {
  const line = text.slice(0, 80);
  if (line.length >= 73 && line[72] === 'S') return true;
  return /\bIGES\b/.test(text.slice(0, 480));
}

export function isBinaryStl(bytes: Uint8Array): boolean {
  if (bytes.length < 84) return false;
  const n = bytes[80] | (bytes[81] << 8) | (bytes[82] << 16) | (bytes[83] << 24);
  return n >= 0 && n < 50_000_000 && 84 + 50 * n === bytes.length;
}

function isStl(bytes: Uint8Array, text: string): boolean {
  const trim = text.trimStart();
  if (/^solid\b/i.test(trim) && /facet|vertex/i.test(text.slice(0, 4000))) return true;
  return isBinaryStl(bytes);
}

function looksObj(text: string): boolean {
  return /(^|\n)\s*v\s+[+-]?\d/m.test(text) && !/^solid\b/i.test(text.trimStart());
}

function looksPointText(text: string): boolean {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));
  let ok = 0;
  for (const line of lines.slice(0, 16)) {
    const p = line.replace(/[,;]/g, ' ').trim().split(/\s+/);
    if (p.length >= 3 && p.slice(0, 3).every((x) => x !== '' && isFinite(+x))) ok++;
  }
  return ok >= 2;
}

/** Classify a file that has already been gunzipped. Extension first, content when the name is missing or generic. */
export function sniffImport(name: string, bytes: Uint8Array): Sniff {
  const text = headText(bytes);
  const trim = text.trimStart();
  if (trim.startsWith('ISO-10303-21')) return { kind: 'reference', format: 'step' };
  if (/^ply\b/i.test(trim)) return { kind: 'mesh', format: 'ply' };
  if (isIges(text)) return { kind: 'reference', format: 'iges' };
  if (isStl(bytes, text)) return { kind: 'mesh', format: 'stl' };
  if (looksObj(text)) return { kind: 'mesh', format: 'obj' };
  const ext = extensionOf(name);
  if (looksPointText(text) && (ext === '' || ext === 'csv' || MESH_EXT.has(ext)))
    return { kind: 'mesh', format: ext === 'csv' ? 'csv' : 'xyz' };
  const byExt = kindFromExtension(name);
  if (byExt === 'reference') return { kind: 'reference', format: ext === 'igs' || ext === 'iges' ? 'iges' : 'step' };
  if (byExt === 'mesh') {
    if ((ext === 'txt' || ext === 'xyz' || ext === 'asc' || ext === 'csv') && !looksPointText(text))
      return { kind: 'reject', reason: 'This text file does not look like a point list (x y z).' };
    if (ext === 'ply') return { kind: 'mesh', format: 'ply' };
    if (ext === 'obj') return { kind: 'mesh', format: 'obj' };
    if (ext === 'stl') return { kind: 'mesh', format: 'stl' };
    if (ext === 'csv') return { kind: 'mesh', format: 'csv' };
    return { kind: 'mesh', format: 'xyz' };
  }
  return { kind: 'reject', reason: 'Use STL, PLY, OBJ, STEP/STP, IGES/IGS, or an XYZ, TXT or CSV point file.' };
}

/** A name the mesh parser and the CAD kernel can both read. Keeps a matching extension. */
export function nameForFormat(name: string, format: Sniff extends { format: infer F } ? F : string): string {
  const ext = extensionOf(name);
  const meshOk = format === 'xyz' && ['xyz', 'txt', 'asc', 'csv'].includes(ext)
    || format === 'csv' && ext === 'csv'
    || format === 'stl' && ext === 'stl'
    || format === 'ply' && ext === 'ply'
    || format === 'obj' && ext === 'obj';
  const cadOk = format === 'step' && (ext === 'stp' || ext === 'step')
    || format === 'iges' && (ext === 'igs' || ext === 'iges');
  const bare = name.replace(/\.gz$/i, '');
  if (meshOk || cadOk) return bare;
  const base = bare.replace(/\.[^.]+$/, '') || 'import';
  const suffix = format === 'step' ? 'stp' : format === 'iges' ? 'igs' : format === 'csv' ? 'csv' : format === 'xyz' ? 'xyz' : format;
  return `${base}.${suffix}`;
}
