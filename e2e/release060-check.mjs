// 2026.0.60: free CAD placement of distance and angle.
// Four wedges, unlimited pull-out, solid witnesses, four handles, bare value.
// Does not touch model-lock baselines.
// node e2e/release060-check.mjs [URL|-] [--shots dir]
import { chromium } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = requireFixture('beispielteil.stl.gz');
const argv = process.argv.slice(2);
const shotAt = argv.indexOf('--shots');
const shotDir = shotAt >= 0 ? argv[shotAt + 1] : '';
const args = argv.filter((a, i) => a !== '--shots' && (shotAt < 0 || i !== shotAt + 1) && !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8792/'; srv = spawn('npx', ['serve', '-l', '8792', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
if (shotDir) mkdirSync(shotDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'nodemo');
await sleep(800);
await page.setInputFiles('#file', STL);
await page.waitForSelector('#unit-dlg', { timeout: 180000 });
await page.click('#unit-dlg [data-ok]');
await sleep(2000);

const report = await page.evaluate(async () => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const bad = [];
  const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
  const add = (type, fit) => {
    const f = { id: S.nextId++, name: type + ' ' + S.nextId, type, measured: { ...Z, type, ...fit }, pointCount: 0, method: 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0) };
    S.features.push(f); S.typeCount[type] = (S.typeCount[type] ?? 0) + 1; return f;
  };
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  S.modelVisible = false;
  const qa = add('Punkt', { center: [0, 0, 20], normal: [0, 0, 1] });
  const qb = add('Punkt', { center: [40, 0, 20], normal: [0, 0, 1] });
  A.startDistanceMode();
  S.mode.a = qa.id; S.mode.b = qb.id; S.mode.comp = '3D'; S.mode.planeId = 'XY'; S.mode.plane = [0, 0, 1];
  A.updateDistancePreview();
  await A.commitPreview(); await w(30);
  S.mode = null; S.preview = null;
  const dist = S.features.filter((f) => f.type === 'Abstand').at(-1);
  dist.dim.height = 8; dist.dim.along = 0.5;
  const g0 = A.dimGeometry(dist.measured, '3D', dist.dim, [qa.measured, qb.measured]);
  A.viewer.focus([(g0.d1[0] + g0.d2[0]) / 2, (g0.d1[1] + g0.d2[1]) / 2, 20], 36, [0, 0, 1]);
  A.renderAll();
  const kinds = new Set(A.viewer.dimHits.map((h) => h.kind));
  for (const k of ['witness', 'line', 'anchor']) if (!kinds.has(k)) bad.push('distance handle missing ' + k);
  const dashedWitness = A.viewer.prims.children.some((o) => o.type === 'Line' && o.material?.isLineDashedMaterial && o.userData.angleRole == null && !o.userData.dimRole);
  const solidWitness = A.viewer.dimHits.some((h) => h.kind === 'witness');
  if (!solidWitness) bad.push('witness pick missing');
  if (dashedWitness && !g0.dash1 && !g0.dash2) bad.push('in-plane witness is dashed');
  const bare = document.querySelector(`#labels .lbl.bare[data-fid="${3000000 + dist.id}"]`);
  const box = document.querySelector(`#labels .lbl[data-fid="${dist.id}"]:not(.bare)`);
  if (!bare) bad.push('bare distance value missing');
  if (!box) bad.push('distance box missing');
  if (bare && !/\d/.test(bare.innerText)) bad.push('bare value has no number');
  if (bare && /Distance/.test(bare.innerText)) bad.push('bare value has a box title');
  S.hiddenLabels.add(dist.id); A.renderAll();
  const bareHidden = document.querySelector(`#labels .lbl.bare[data-fid="${3000000 + dist.id}"]`);
  const boxHidden = document.querySelector(`#labels .lbl[data-fid="${dist.id}"]:not(.bare)`);
  if (!bareHidden) bad.push('bare value hidden with the box');
  if (boxHidden) bad.push('box stayed visible');
  S.hiddenLabels.delete(dist.id);
  dist.dim.extEnd = 30; dist.dim.height = 8;
  const g1 = A.dimGeometry(dist.measured, '3D', dist.dim, [qa.measured, qb.measured]);
  if (!(len(sub(g1.draw2, g1.d2)) > 20)) bad.push('line did not extend ' + len(sub(g1.draw2, g1.d2)));
  if (len(sub(g1.d2, g1.d1)) > len(sub(g0.d2, g0.d1)) + 0.1) bad.push('extension moved the measured feet');
  const top = add('Ebene', { center: [24, 2, 0], normal: [0, 0, 1] });
  const side = add('Ebene', { center: [0, -2, 18], normal: [1, 0, 0] });
  A.startConstruct('Winkel', 'an-2');
  A.conPick(top.id); A.conPick(side.id);
  await w(40);
  if (S.preview?.fit?.type !== 'Winkel') bad.push('no angle preview');
  else {
    const parents = [top.measured, side.measured];
    const fit = S.preview.fit;
    const bis0 = A.angleGeom(fit, S.mode, parents);
    const bx = bis0.a[0] + bis0.leg[0], by = bis0.a[1] + bis0.leg[1], bz = bis0.a[2] + bis0.leg[2];
    const bl = Math.hypot(bx, by, bz) || 1;
    let prev = S.mode.radius ?? bis0.radius;
    const radii = [prev];
    for (let r = Math.max(prev, 8) + 8; r <= 88; r += 8) {
      const place = { ...S.mode, radius: prev };
      const g = A.angleGeom(fit, place, parents);
      const hit = [g.vertex[0] + bx / bl * r, g.vertex[1] + by / bl * r, g.vertex[2] + bz / bl * r];
      const step = A.dragAngle(fit, place, [hit[0] - g.label[0], hit[1] - g.label[1], hit[2] - g.label[2]], false, null, parents);
      if (Math.abs(step.radius - r) > 2) bad.push('radius left the pointer ' + r + ' -> ' + step.radius.toFixed(2));
      if (step.radius + 0.2 < prev) bad.push('radius jumped back ' + prev + ' -> ' + step.radius);
      radii.push(step.radius);
      prev = step.radius;
      S.mode.radius = step.radius; S.mode.variant = step.variant; S.mode.flip = step.flip; S.mode.sector = step.sector;
    }
    if (!(radii[radii.length - 1] > 60)) bad.push('radius stayed capped ' + radii.join(','));
    const sectors = new Set();
    const dirs = [[1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]];
    S.mode.radius = 20;
    for (const d of dirs) {
      const place = { ...S.mode, radius: 20 };
      const g = A.angleGeom(fit, place, parents);
      const hit = [g.vertex[0] + d[0] * 20, g.vertex[1] + d[1] * 20, g.vertex[2] + d[2] * 20];
      const step = A.dragAngle(fit, place, [hit[0] - g.label[0], hit[1] - g.label[1], hit[2] - g.label[2]], false, null, parents);
      sectors.add(step.sector + ':' + step.variant + ':' + step.flip);
    }
    if (sectors.size < 4) bad.push('sectors ' + [...sectors].join(' | '));
    S.mode.radius = 24; S.mode.sector = 0; S.mode.variant = 'acute'; S.mode.flip = false;
    A.renderAll();
    const legs = A.viewer.prims.children.filter((o) => o.userData.angleRole === 'leg');
    // 0.75.1: a leg that already reaches the arc has no extra line. At most one line per leg.
    if (legs.length > 2) bad.push('legs ' + legs.length);
    for (const leg of legs) {
      const mat = leg.material;
      if (mat?.isLineDashedMaterial) bad.push('leg is dashed');
      const p = leg.geometry.attributes.position.array;
      const v = bis0.vertex;
      const mid = [(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2];
      const away = sub(mid, v);
      const al = len(away) || 1;
      const ray = away.map((x) => x / al);
      const tOf = (x, y, z) => (x - v[0]) * ray[0] + (y - v[1]) * ray[1] + (z - v[2]) * ray[2];
      const lo = Math.min(tOf(p[0], p[1], p[2]), tOf(p[3], p[4], p[5]));
      const hi = Math.max(tOf(p[0], p[1], p[2]), tOf(p[3], p[4], p[5]));
      if (lo < -0.75) bad.push('leg crosses the vertex ' + lo.toFixed(2));
      if (!(lo <= S.mode.radius + 0.5 && hi + 0.5 >= S.mode.radius)) bad.push('leg misses the arc ' + lo.toFixed(2) + '..' + hi.toFixed(2));
    }
    const angKinds = new Set(A.viewer.dimHits.filter((h) => h.id === -2).map((h) => h.kind));
    for (const k of ['leg', 'arc', 'anchor']) if (!angKinds.has(k)) bad.push('angle handle missing ' + k);
    if (!document.querySelector('#labels .lbl.bare[data-fid="-2"]')) bad.push('bare angle value missing');
    if (!document.querySelector('#labels .lbl[data-fid="-12"]')) bad.push('angle box missing');
  }
  return bad;
});

if (report.length) fail(report.join(' | '));
else console.log('release060: handles, sectors, pull-out, bare value');

const shot = async (name, fn, arg) => {
  if (!shotDir) return;
  if (fn) await page.evaluate(fn, arg);
  await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); });
  await sleep(180);
  await page.screenshot({ path: `${shotDir}/${name}.png` });
};
await shot('distance-handles', () => {
  const A = window.__app, S = A.state;
  if (S.preview?.fit?.type === 'Winkel') { S.mode.radius = 18; S.mode.sector = 0; S.mode.variant = 'acute'; S.mode.flip = false; A.commitPreview(); }
  S.mode = null; S.preview = null; S.modelVisible = false;
  A.togglePanel('tree', false); A.togglePanel('dialog', false); A.togglePanel('table', false);
  const dist = S.features.find((f) => f.type === 'Abstand');
  const pts = S.features.filter((f) => f.type === 'Punkt');
  for (const g of S.features) S.hidden.add(g.id);
  S.hidden.delete(dist.id); S.hidden.delete(pts[0].id); S.hidden.delete(pts[1].id);
  S.hiddenLabels.delete(dist.id);
  dist.dim.height = 16; dist.dim.along = 0.78; dist.dim.extEnd = 18; dist.dim.ext1 = 8;
  S.labelOffsets.set(dist.id, [6, -28, 10]);
  const g = A.dimGeometry(dist.measured, '3D', dist.dim, pts.map((p) => p.measured));
  A.viewer.focus([(g.d1[0] + g.d2[0]) / 2, -4, 22], 28, [0, -0.45, 0.9]);
  S.sel = [dist.id];
  A.renderAll();
});
await shot('angle-sector-0', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  if (!ang) return;
  const planes = S.features.filter((f) => f.type === 'Ebene');
  for (const g of S.features) S.hidden.add(g.id);
  S.hidden.delete(ang.id); S.hidden.delete(planes[0].id); S.hidden.delete(planes[1].id);
  ang.ang = { ...ang.ang, variant: 'acute', supplement: false, flip: false, sector: 0, radius: 22, along: 0.7, leg: 36 };
  S.labelOffsets.set(ang.id, [16, 0, 18]);
  A.viewer.focus(ang.measured.center, 28, [0, 1, 0]);
  S.sel = [ang.id];
  A.togglePanel('tree', false); A.togglePanel('dialog', false); A.togglePanel('table', false);
  A.renderAll();
});
for (const sector of [1, 2, 3]) {
  await shot('angle-sector-' + sector, (sector) => {
    const A = window.__app, S = A.state;
    const ang = S.features.find((f) => f.type === 'Winkel');
    if (!ang) return;
    const variant = sector === 1 || sector === 3 ? 'supplement' : 'acute';
    const flip = sector === 2 || sector === 3;
    ang.ang = { ...ang.ang, variant, supplement: variant === 'supplement', flip, sector, radius: 22, along: 0.7, leg: 36 };
    A.renderAll();
  }, sector);
}
await shot('angle-pulled-out', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  if (!ang) return;
  ang.ang = { ...ang.ang, variant: 'acute', supplement: false, flip: false, sector: 0, radius: 70, leg: 90, along: 0.4 };
  S.labelOffsets.set(ang.id, [18, 0, 24]);
  A.viewer.focus(ang.measured.center, 80, [0, 1, 0]);
  A.renderAll();
});

if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'release060: FEHLER' : 'release060: OK');
