// One HTML file for a double-click test. No server, no OpenCascade.
// The HTML and the zip are not committed. npm run build:offline
import { build } from 'vite';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'dist-offline');
const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const HTML_NAME = `Eye-of-Torus-${VERSION.replace(/^2026\./, '')}-offline.html`;
const ZIP_NAME = `eye-of-torus-${VERSION}-offline.zip`;
const PDF_NAME = `Eye-of-Torus-Quickstart-${VERSION}.pdf`;
const LIMIT = 25 * 1024 * 1024;
const CAD_NOTE = 'CAD import (OpenCascade) is temporarily unavailable in this offline test version. It will return in the regular web version.';

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}
function mime(file) {
  if (file.endsWith('.webp')) return 'image/webp';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.jpg') || file.endsWith('.jpeg')) return 'image/jpeg';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  if (file.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}
function b64(buf) { return Buffer.from(buf).toString('base64'); }
function dataUri(file, buf) { return `data:${mime(file)};base64,${b64(buf)}`; }

function docsMap() {
  const dir = join(root, 'public/docs');
  const map = {};
  for (const p of walk(dir)) {
    const name = relative(dir, p).replaceAll('\\', '/');
    map[name] = dataUri(name, readFileSync(p));
  }
  return map;
}
function samples(includeMeshes) {
  const index = JSON.parse(readFileSync(join(root, 'public/samples/index.json'), 'utf8'));
  const files = {};
  const listed = index.filter((s) => !s.cad).map((s) => {
    const thumbPath = join(root, 'public/samples', s.thumb);
    const copy = { ...s, thumb: dataUri(s.thumb, readFileSync(thumbPath)) };
    if (includeMeshes && !s.cad) files[s.file] = b64(readFileSync(join(root, 'public/samples', s.file)));
    return copy;
  });
  return { index: listed, files };
}

function rewriteWorkers(jsByRel) {
  const re = /new Worker\(new URL\(new URL\(`([^`]+\.js)`,import\.meta\.url\)\.href,``\+import\.meta\.url\),\{type:`module`\}\)/g;
  const keyOf = (name) => {
    const key = Object.keys(jsByRel).find((k) => k.endsWith('/' + name) || k === name);
    if (!key) throw new Error('worker not found: ' + name);
    return key;
  };
  const classic = (name) => {
    const rel = keyOf(name);
    let src = jsByRel[rel].replaceAll('new Worker(self.location.href,{type:`module`})', 'new Worker(self.location.href)');
    src = src.replace(re, (_full, inner) => inner === name
      ? 'new Worker(self.location.href)'
      : `new Worker(URL.createObjectURL(new Blob([${JSON.stringify(classic(inner))}],{type:"text/javascript"})))`);
    return src;
  };
  const embed = (rel) => {
    const name = rel.split('/').pop();
    return jsByRel[rel].replace(re, (_full, inner) => `new Worker(URL.createObjectURL(new Blob([${JSON.stringify(classic(inner))}],{type:"text/javascript"})))`);
  };
  return embed;
}

function pack(builtHtml, jsByRel, css, mainRel, includeMeshes) {
  const embed = rewriteWorkers({ ...jsByRel });
  const js = embed(mainRel);
  if (/new Worker\(new URL\(/.test(js)) throw new Error('a worker URL was left in the offline script');
  const docs = docsMap();
  const sample = samples(includeMeshes);
  const boot = `<script>globalThis.__MW_DOCS=${JSON.stringify(docs)};globalThis.__MW_SAMPLES=${JSON.stringify(sample)};</script>`;
  let html = builtHtml;
  html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, `<style>${css}</style>`);
  html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, `${boot}<script type="module">${js}</script>`);
  if (html.includes('src=".') || html.includes("src='.") || html.includes('href=".')) throw new Error('offline HTML still points at a relative file');
  if (!html.includes(CAD_NOTE)) throw new Error('offline HTML is missing the temporary CAD note');
  return html;
}

const built = await build({ configFile: join(root, 'vite.offline.config.ts'), root });
if (Array.isArray(built)) throw new Error('unexpected multi-config build');
const htmlPath = join(outDir, 'index.html');
const builtHtml = readFileSync(htmlPath, 'utf8');
const mainMatch = builtHtml.match(/<script type="module"[^>]*src="([^"]+)"/);
const cssMatch = builtHtml.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/);
if (!mainMatch || !cssMatch) throw new Error('offline build did not emit one script and one stylesheet');
const mainRel = mainMatch[1].replace(/^\.\//, '');
const css = readFileSync(join(outDir, cssMatch[1].replace(/^\.\//, '')), 'utf8');
const jsByRel = {};
for (const p of walk(outDir)) {
  if (!p.endsWith('.js')) continue;
  jsByRel[relative(outDir, p).replaceAll('\\', '/')] = readFileSync(p, 'utf8');
}
if (!jsByRel[mainRel]) throw new Error('main script missing: ' + mainRel);
const wasm = walk(outDir).find((p) => p.endsWith('.wasm') && statSync(p).size > 1000);
if (wasm) throw new Error('OpenCascade wasm leaked into the offline build: ' + wasm);

const withSamples = pack(builtHtml, jsByRel, css, mainRel, true);
const withoutSamples = pack(builtHtml, jsByRel, css, mainRel, false);
const readme = [
  `Double-click ${HTML_NAME}. It opens in the browser. Quickstart opens in its own window and scrolls. The PDF in this folder is the same guide.`,
  CAD_NOTE + ' This file has no CAD sample.',
  'Mesh import, features, constructions, distances, angles, the view, and tolerances run on this computer. Nothing is uploaded.',
].join('\n') + '\n';

const pdfSrc = process.env.QS_PDF || join('/opt/cursor/artifacts', PDF_NAME);
if (!existsSync(pdfSrc)) throw new Error('Quickstart PDF is missing. Generate it before the offline zip: ' + pdfSrc);

function zipOf(html) {
  const dir = join('/tmp', 'mw-offline-' + (html === withSamples ? 'with' : 'without'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, HTML_NAME), html);
  writeFileSync(join(dir, 'README.txt'), readme);
  const zip = dir + '.zip';
  try { unlinkSync(zip); } catch { /* first build */ }
  const z = spawnSync('zip', ['-j', '-q', '-X', zip, join(dir, HTML_NAME), join(dir, 'README.txt'), pdfSrc], { encoding: 'utf8' });
  if (z.status !== 0) throw new Error(z.stderr || 'zip failed');
  return { zip, bytes: statSync(zip).size, htmlBytes: Buffer.byteLength(html) };
}
const a = zipOf(withSamples);
const b = zipOf(withoutSamples);
const chosen = a.bytes <= LIMIT ? a : b;
const destDir = '/opt/cursor/artifacts';
mkdirSync(destDir, { recursive: true });
const dest = join(destDir, ZIP_NAME);
spawnSync('cp', [chosen.zip, dest]);
console.log(JSON.stringify({
  withSamples: { html: a.htmlBytes, zip: a.bytes },
  withoutSamples: { html: b.htmlBytes, zip: b.bytes },
  delivered: chosen === a ? 'with samples' : 'without samples',
  zip: dest,
  zipBytes: statSync(dest).size,
}, null, 2));
