// 2026.0.58: principal dimension plane, dialog settings, drag, free view cube.
// Does not touch model-lock baselines.
// node e2e/release058-check.mjs [URL|-] [--shots dir]
import { chromium } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const shotAt = argv.indexOf('--shots');
const shotDir = shotAt >= 0 ? argv[shotAt + 1] : '';
const args = argv.filter((a, i) => a !== '--shots' && (shotAt < 0 || i !== shotAt + 1) && !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8788/'; srv = spawn('npx', ['serve', '-l', '8788', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
if (shotDir) mkdirSync(shotDir, { recursive: true });
const docPath = fileURLToPath(new URL('../docs/berechnung-abstand-winkel.md', import.meta.url));
const doc = readFileSync(docPath, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
if (!/Punkt–Punkt/.test(doc) || !/Ebene–Ebene/.test(doc) || !/Achse–Achse/.test(doc) || !/Maßebene/.test(doc) || !/180−x/.test(doc))
  fail('German calculation doc is missing a section');
const STL = requireFixture('beispielteil.stl.gz');
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'nodemo');
await sleep(1200);
await page.setInputFiles('#file', STL);
await page.waitForSelector('#unit-dlg', { timeout: 180000 });
await page.click('#unit-dlg [data-ok]');
await sleep(2500);

const report = await page.evaluate(async () => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
  const add = (type, fit) => {
    const f = { id: S.nextId++, name: type + ' ' + S.nextId, type, measured: { ...Z, type, ...fit }, pointCount: 0, method: 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0) };
    S.features.push(f); S.typeCount[type] = (S.typeCount[type] ?? 0) + 1; return f;
  };
  const deg = (d) => d * Math.PI / 180;
  const look = (thetaDeg) => {
    const t = deg(thetaDeg);
    A.viewer.focus([0, 0, 20], 50, [0, Math.sin(t), Math.cos(t)]);
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);

  look(0);
  const pa = add('Ebene', { center: [0, 0, 20], normal: [0.05, 0.02, 0.998] });
  const pb = add('Ebene', { center: [36, 8, 31], normal: [-0.04, 0.03, 0.998] });
  A.startDistanceMode();
  S.mode.a = pa.id; S.mode.b = pb.id; S.mode.slot = 0; S.mode.comp = '3D';
  look(0);
  A.proposeDimPlane(true);
  A.updateDistancePreview();
  A.renderAll();
  if (S.mode.planeId !== 'XY') out.push('top view plane ' + S.mode.planeId);
  look(47);
  A.proposeDimPlane(true);
  if (S.mode.planeId !== 'XY') out.push('47° should stay XY, got ' + S.mode.planeId);
  look(52);
  A.proposeDimPlane(true);
  if (S.mode.planeId !== 'XZ') out.push('52° should switch to XZ, got ' + S.mode.planeId);
  look(47);
  A.proposeDimPlane(true);
  if (S.mode.planeId !== 'XZ') out.push('back to 47° should keep XZ, got ' + S.mode.planeId);
  look(40);
  A.proposeDimPlane(true);
  if (S.mode.planeId !== 'XY') out.push('40° should return to XY, got ' + S.mode.planeId);

  const shown = [...document.querySelectorAll('#dialog [data-comp]:not([hidden])')].map((b) => b.dataset.comp);
  if (shown.join(',') !== '3D,X,Y') out.push('XY comps ' + shown.join(','));
  const all = [...document.querySelectorAll('#dialog [data-comp]')].map((b) => b.dataset.comp);
  if (all.join(',') !== '3D,X,Y,Z') out.push('comp order ' + all.join(','));
  A.setDimPlaneId('YZ');
  if (S.mode.planeId !== 'YZ' || Math.abs(Math.abs(dot(S.mode.plane, [1, 0, 0])) - 1) > 1e-6) out.push('dropdown plane ' + S.mode.planeId);
  const yz = [...document.querySelectorAll('#dialog [data-comp]:not([hidden])')].map((b) => b.dataset.comp);
  if (yz.join(',') !== '3D,Y,Z') out.push('YZ comps ' + yz.join(','));
  if (!document.getElementById('ctx-panel').classList.contains('hidden')) out.push('action bar visible during distance');

  A.setDimPlaneId('XY');
  S.mode.comp = '3D';
  A.updateDistancePreview();
  await A.commitPreview(); await w(40);
  const dist = S.features.filter((f) => f.type === 'Abstand').at(-1);
  if (!dist?.dim?.plane || dist.dim.planeId !== 'XY') out.push('stored plane ' + dist?.dim?.planeId);
  const qa = add('Punkt', { center: [0, 0, 20], normal: [0, 0, 1] });
  const qb = add('Punkt', { center: [40, 0, 20], normal: [0, 0, 1] });
  A.startDistanceMode();
  S.mode.a = qa.id; S.mode.b = qb.id; S.mode.comp = '3D'; S.mode.planeId = 'XY'; S.mode.plane = [0, 0, 1];
  A.updateDistancePreview();
  await A.commitPreview(); await w(30);
  const line = S.features.filter((f) => f.type === 'Abstand').at(-1);
  const pts = [qa.measured, qb.measured];
  line.dim.height = 6; line.dim.along = 0.5;
  const g0 = A.dimGeometry(line.measured, '3D', line.dim, pts);
  const w0 = len(sub(g0.w1[1], g0.w1[0])) + len(sub(g0.w2[1], g0.w2[0]));
  const nudged = A.nudgeDim(line.measured, '3D', line.dim, g0.side.map((v) => v * 22), pts);
  if (!(Math.abs(nudged.height - 6) > 10)) out.push('drag did not move the line ' + nudged.height);
  line.dim.height = nudged.height; line.dim.along = 0.2;
  const g1 = A.dimGeometry(line.measured, '3D', line.dim, pts);
  const w1 = len(sub(g1.w1[1], g1.w1[0])) + len(sub(g1.w2[1], g1.w2[0]));
  if (!(w1 > w0 + 10)) out.push('witnesses did not extend ' + w0 + ' -> ' + w1);
  const slide = Math.abs(dot(sub(g1.label, g1.d1), g1.u));
  const mid = len(sub(g1.d2, g1.d1)) * 0.5;
  if (Math.abs(slide - mid) < 1) out.push('label stayed in the middle ' + slide);
  look(80);
  A.renderAll();
  if (dist.dim.planeId !== 'XY' || line.dim.planeId !== 'XY') out.push('committed plane followed the view');

  A.startConstruct('Winkel', 'an-2');
  A.conPick(pa.id); A.conPick(pb.id); await w(40);
  if (S.preview?.fit?.type !== 'Winkel') out.push('angle preview missing');
  else if (document.getElementById('ctx-panel') && !document.getElementById('ctx-panel').classList.contains('hidden')) out.push('action bar visible during angle');
  else {
    const fit = S.preview.fit;
    const u = [fit.p1[0] - fit.center[0], fit.p1[1] - fit.center[1], fit.p1[2] - fit.center[2]];
    const ul = len(u) || 1;
    const off = u.map((v) => v / ul * 28);
    const r0 = S.mode.radius ?? 0;
    const dragged = A.dragAngle(fit, S.mode, off, false);
    if (!(dragged.radius > Math.max(8, r0) + 4)) out.push('arc radius did not grow ' + r0 + ' -> ' + dragged.radius);
    S.mode.radius = dragged.radius; S.mode.along = dragged.along;
    await A.commitPreview(); await w(20);
  }
  const ang = S.features.find((f) => f.type === 'Winkel');
  if (!ang?.ang?.plane) out.push('angle plane not stored');
  if (!document.querySelector('#dialog #d-dim-plane')) out.push('plane dropdown missing');
  if (!document.querySelector('#dialog [data-ang="supp"]')) out.push('angle variant missing from dialog');

  const cube = document.getElementById('navcube').getBoundingClientRect();
  const scene = document.getElementById('scene').getBoundingClientRect();
  const dlg = document.getElementById('dialog-pane').getBoundingClientRect();
  const overlap = !(cube.right < dlg.left || cube.left > dlg.right || cube.bottom < dlg.top || cube.top > dlg.bottom);
  if (overlap) out.push('dialog covers the view cube');
  if (cube.left < scene.left - 1 || cube.bottom > scene.bottom + 1) out.push('cube outside the view');
  const hit = document.elementFromPoint(cube.left + cube.width / 2, cube.top + cube.height / 2);
  if (!hit || hit.closest('#ctx-panel') || hit.closest('#dialog-pane')) out.push('view cube covered by ' + (hit && hit.id));
  A.showDocs('distance');
  const help = document.getElementById('doc-distance')?.innerText ?? '';
  if (!/dimension plane/i.test(help) || !/180/.test(help) || !/centroid/i.test(help)) out.push('help missing calculation rules');
  return { out, dist: dist?.id, ang: ang?.id };
});
if (report.out?.length) fail(report.out.join(' | '));
else console.log('release058: plane, drag, dialog, cube, help');

const shot = async (name, fn) => {
  if (!shotDir) return;
  await page.evaluate(() => document.getElementById('help-view')?.classList.add('hidden'));
  if (fn) await page.evaluate(fn);
  await sleep(250);
  await page.screenshot({ path: `${shotDir}/${name}.png` });
};
await shot('distance-xy-tilted', () => {
  const A = window.__app, S = A.state;
  S.modelVisible = false;
  const planes = S.features.filter((f) => f.type === 'Ebene');
  S.mode = null; S.preview = null;
  A.viewer.focus([18, 4, 26], 45, [0, 0.02, 1]);
  A.startDistanceMode();
  S.mode.a = planes[0].id; S.mode.b = planes[1].id; S.mode.comp = '3D';
  S.mode.planeId = null;
  A.proposeDimPlane(false);
  A.updateDistancePreview();
  for (const g of S.features) S.hidden.add(g.id);
  S.hidden.delete(planes[0].id); S.hidden.delete(planes[1].id);
  A.renderAll();
});
await shot('distance-orbit-xz', () => {
  const A = window.__app, S = A.state;
  A.viewer.focus([18, 4, 26], 45, [0, Math.sin(52 * Math.PI / 180), Math.cos(52 * Math.PI / 180)]);
  A.proposeDimPlane(true);
  A.renderAll();
});
await shot('angle-arc-dragged', () => {
  const A = window.__app, S = A.state;
  const planes = S.features.filter((f) => f.type === 'Ebene');
  const side = S.features.find((f) => f.type === 'Ebene' && Math.abs(f.measured.normal[0]) > 0.9) ?? (() => {
    const f = { id: S.nextId++, name: 'Ebene side', type: 'Ebene', measured: { type: 'Ebene', center: [18, 4, 26], normal: [1, 0, 0], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 }, pointCount: 0, method: 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0) };
    S.features.push(f); return f;
  })();
  S.mode = null; S.preview = null;
  A.startConstruct('Winkel', 'an-2');
  A.conPick(planes[0].id); A.conPick(side.id);
  S.mode.planeId = 'XY'; S.mode.plane = [0, 0, 1];
  const fit = S.preview.fit;
  const u = [fit.p1[0] - fit.center[0], fit.p1[1] - fit.center[1], fit.p1[2] - fit.center[2]];
  const n = A.dragAngle(fit, S.mode, u.map((v) => v * 36), false);
  S.mode.radius = Math.max(n.radius, 42); S.mode.along = 0.35; S.mode.variant = 'acute'; S.mode.supplement = false;
  for (const g of S.features) S.hidden.add(g.id);
  S.hidden.delete(planes[0].id); S.hidden.delete(side.id);
  A.viewer.focus(fit.center, 50, [0.15, -0.2, 1]);
  A.renderAll();
});
await shot('dialog-settings', () => {
  const A = window.__app, S = A.state;
  const planes = S.features.filter((f) => f.type === 'Ebene');
  S.mode = null; S.preview = null;
  A.viewer.focus([18, 4, 26], 40, [0, 0.05, 1]);
  A.startDistanceMode();
  S.mode.a = planes[0].id; S.mode.b = planes[1].id; S.mode.comp = '3D';
  S.mode.planeId = 'XY'; S.mode.plane = [0, 0, 1];
  A.updateDistancePreview();
  A.renderAll();
});
await shot('view-cube-free', () => {
  const A = window.__app, S = A.state;
  S.modelVisible = true;
  A.viewer.focus([40, 30, 15], 80, [0.4, -0.7, 0.6]);
  A.renderAll();
});

if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'release058: FEHLER' : 'release058: OK');
