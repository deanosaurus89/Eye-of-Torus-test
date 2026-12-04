// 2026.0.81: alignment decision tree, live controls, extract measured, scan-to-CAD color map.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8870/';
  srv = spawn('npx', ['serve', '-l', '8870', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode);
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });

  const before = await page.evaluate(() => {
    const A = window.__app;
    const g = A.viewer.model.geometry;
    const p = g.getAttribute('position').array;
    const idx = g.index.array;
    A.startAnchor('Punkt');
    A.anchorPick({ tri: 0, point: [p[3 * idx[0]], p[3 * idx[0] + 1], p[3 * idx[0] + 2]], normal: [0, 0, 1] });
    A.anchorCommit();
    const f = A.state.features[A.state.features.length - 1];
    A.addControl('X', f.id);
    const c = A.state.controls.find((x) => x.featureIds[0] === f.id && x.kind === 'X');
    c.nominal = f.measured.center[0];
    A.renderAll();
    return f.measured.center[0];
  });
  await page.click('button.tab[data-tab="merkmale"]');
  await page.click('#btn-align-open');
  const tree = await page.evaluate(() => document.getElementById('dialog')?.innerText || '');
  if (!/Scan to CAD/i.test(tree) || !/Geometry to Geometry/i.test(tree)) fail('decision tree missing ' + tree.slice(0, 400));
  if (!/best first step/i.test(tree)) fail('scan hint missing');
  await page.click('[data-path="geom"]');
  const geom = await page.evaluate(() => document.getElementById('dialog')?.innerText || '');
  if (!/functional datums/i.test(geom)) fail('geometry hint missing ' + geom.slice(0, 300));
  await page.click('[data-path="scan"]');
  await page.click('[data-pre="points"]');
  await page.waitForSelector('#align-split');
  const pairs = await page.evaluate(() => {
    const A = window.__app;
    const g = A.viewer.model.geometry;
    const p = g.getAttribute('position').array;
    const v = (i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
    const ix = g.index.array;
    const a = v(ix[0]), b = v(ix[1]), c = v(ix[2]);
    A.alignAddPair(a, [a[0] + 5, a[1], a[2]]);
    A.alignAddPair(b, [b[0] + 5, b[1], b[2]]);
    A.alignAddPair(c, [c[0] + 5, c[1], c[2]]);
    return 3;
  });
  if (pairs !== 3) fail('pairs');
  await page.click('[data-solve]');
  await page.waitForFunction((x0) => {
    const f = window.__app.state.features.find((q) => q.type === 'Punkt');
    return !!f && Math.abs(f.measured.center[0] - (x0 + 5)) < 0.5 && !document.getElementById('align-split') && !!document.querySelector('[data-edit]');
  }, before, { timeout: 60000 });
  const after = await page.evaluate(() => {
    const A = window.__app;
    const f = A.state.features.find((x) => x.type === 'Punkt');
    return {
      x: f?.measured?.center?.[0],
      split: !!document.getElementById('align-split'),
      edit: !!document.querySelector('[data-edit]'),
      table: document.getElementById('ctrl-table')?.innerText || '',
    };
  });
  if (after.split || !after.edit) fail('Solve did not leave the split ' + JSON.stringify(after));
  if (Math.abs((after.x ?? 0) - (before + 5)) > 0.5) fail('control geometry did not follow the alignment ' + JSON.stringify({ before, after: after.x }));
  if (!after.table.includes(after.x.toFixed(3).slice(0, 5)) && !after.table.includes(String(Math.round(after.x * 100) / 100))) {
    const shown = after.table.replace(/\s+/g, ' ').slice(0, 240);
    if (!shown.includes(after.x.toFixed(1))) fail('table did not refresh ' + shown + ' x=' + after.x);
  }
  await page.click('[data-edit]');
  await page.waitForSelector('#align-split');
  await page.click('[data-cancel]');

  const extracted = await page.evaluate(async () => {
    const A = window.__app;
    const face = A.cad.faces.find((f) => f.geom?.type === 'Ebene') || A.cad.faces.find((f) => f.geom);
    if (!face) return { ok: false, why: 'no face' };
    A.startFitMode(face.geom.type === 'Ebene' ? 'Ebene' : face.geom.type, 'soll');
    await A.previewFromCad({ id: face.id, p: face.center, normal: face.geom.normal || [0, 0, 1] });
    A.confirmNominal();
    const f = A.state.features.find((x) => x.soll?.fit);
    A.alignMode = null;
    A.state.mode = null;
    if (f) A.state.sel = [f.id];
    A.renderAll();
    const dlg = document.getElementById('dialog')?.innerText || '';
    return { ok: !!f, dlg: dlg.includes('Extraction') && dlg.includes('Extract') && dlg.includes('Max distance') && dlg.includes('Max angle'), text: dlg.slice(0, 280) };
  });
  if (!extracted.ok || !extracted.dlg) fail('extract measured dialog ' + JSON.stringify(extracted));

  await page.click('button.tab[data-tab="analyze"]');
  await page.click('#btn-cad-cmap');
  await page.waitForFunction(() => /Color map/i.test(document.getElementById('tree')?.innerText || '') && !!document.getElementById('cad-colorbar'), null, { timeout: 90000 });
  const map = await page.evaluate(() => ({
    name: document.getElementById('tree')?.innerText || '',
    bar: !!document.getElementById('cad-colorbar'),
  }));
  if (!/Color map/i.test(map.name) || !map.bar) fail('color map missing ' + JSON.stringify(map));
  if (errors.length) fail(errors.join('\n'));
  console.log('release081: OK');
} finally {
  await browser.close();
  srv?.kill();
}
