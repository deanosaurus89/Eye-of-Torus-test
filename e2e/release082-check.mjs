// 2026.0.82: multi-select extract, Home color map, curve support plane, full unsewn shell.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8872/';
  srv = spawn('npx', ['serve', '-l', '8872', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

function half(ang0) {
  const pos = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const a = ang0 + 0.04 + ((Math.PI - 0.08) * i) / 7;
    pos.push(10 * Math.cos(a), 10 * Math.sin(a), j * 2);
  }
  return pos;
}

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode);
  const home = await page.locator('#btn-home-cmap').getAttribute('title');
  if (!/signed distance/i.test(home || '')) fail('Home color map tooltip ' + home);
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  await page.click('#btn-home-cmap');
  await page.waitForFunction(() => /scan|CAD/i.test(document.getElementById('toast')?.textContent || document.getElementById('status')?.textContent || ''));
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.click('#btn-home-cmap');
  await page.waitForFunction(() => /Color map/i.test(document.getElementById('tree')?.innerText || ''), null, { timeout: 90000 });

  const shell = await page.evaluate((cloud) => {
    const A = window.__app;
    const pack = (id, ang) => ({
      id, type: 'NURBS', detail: '', area: 1, center: [0, 0, 5], visible: true,
      tess: { positions: new Float32Array(ang), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(ang.length) },
      geom: null, res: null,
    });
    const prev = A.cad.faces.slice();
    A.cad.faces.length = 0;
    A.cad.faces.push(pack(0, cloud[0]), pack(1, cloud[1]));
    A.startFitMode('auto', 'soll');
    const bad = { type: 'Zylinder', center: [1.6, 0, 5], normal: [0.35, 0, 0.94], radius: 12.5, length: 10, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const full = A.expandShell(0, bad, false);
    const halfOnly = A.expandShell(0, bad, true);
    A.cad.faces.length = 0;
    prev.forEach((f) => A.cad.faces.push(f));
    return { ids: full.ids, closed: !!full.fit.closedSolid, half: halfOnly.ids };
  }, [half(0), half(Math.PI)]);
  if (shell.ids.length < 2 || !shell.closed || shell.half.length !== 1) fail('full shell join ' + JSON.stringify(shell));

  const made = await page.evaluate(async () => {
    const A = window.__app;
    const faces = A.cad.faces.filter((f) => f.geom?.type === 'Ebene').slice(0, 2);
    if (faces.length < 2) return { ok: false, n: faces.length };
    for (const face of faces) {
      A.startFitMode('Ebene', 'soll');
      await A.previewFromCad({ id: face.id, p: face.center, normal: face.geom.normal });
      A.confirmNominal();
    }
    const noms = A.state.features.filter((f) => f.soll?.fit);
    A.state.sel = noms.slice(0, 2).map((f) => f.id);
    A.openTreeMenu(200, 200, 'feature', noms[0].id);
    const menu = document.querySelector('.ctx-menu')?.innerText || '';
    const before = document.querySelector('#q-undo')?.getAttribute('title') || '';
    await A.extractSelectedMeasured();
    const after = document.querySelector('#q-undo')?.getAttribute('title') || '';
    const circleFace = A.cad.faces.find((f) => f.geom?.edges?.some((e) => e.kind === 'circle'));
    let support = '';
    if (circleFace) {
      const edge = circleFace.geom.edges.find((e) => e.kind === 'circle');
      A.startFitMode('Kreis', 'soll');
      await A.previewFromCad({ id: circleFace.id, p: edge.mid, normal: edge.normal || [0, 0, 1] });
      A.confirmNominal();
      const f = A.state.features.filter((x) => x.soll?.fit?.type === 'Kreis').pop();
      A.state.mode = null;
      A.state.sel = [f.id];
      A.renderAll();
      support = document.getElementById('dialog')?.innerText || '';
    }
    return { ok: true, menu, before, after, support };
  });
  if (!made.ok) fail('need two planes ' + JSON.stringify(made));
  if (!/Extract measured/i.test(made.menu)) fail('multi-select menu ' + made.menu);
  if (!/Extract measured/i.test(made.after) || made.after === made.before) fail('extract was not one undo step ' + JSON.stringify({ before: made.before, after: made.after }));
  if (!/Support plane/i.test(made.support) || !/Auto \(nearby points\)/i.test(made.support) || !/Ring/i.test(made.support) || !/Existing plane/i.test(made.support) || !/Re-extract|Extract measured/i.test(made.support)) {
    fail('support plane controls ' + made.support.slice(0, 400));
  }
  if (errors.length) fail(errors.join('\n'));
  if (!process.exitCode) console.log('release082: OK');
} finally {
  await browser.close();
  srv?.kill();
}
