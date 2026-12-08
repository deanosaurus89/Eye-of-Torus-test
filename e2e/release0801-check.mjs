// 2026.0.80.1: full-circle default, thin created curves, 5-point slot, one scan mesh in the split view.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8868/';
  srv = spawn('npx', ['serve', '-l', '8868', 'dist'], { stdio: 'ignore' });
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

  const circle = await page.evaluate(async () => {
    const A = window.__app;
    A.startFitMode('Kreis', 'soll');
    const face = A.cad.faces.find((f) => f.geom?.edges?.some((e) => e.kind === 'circle' && (e.radius ?? 0) > 2));
    const edge = face.geom.edges.find((e) => e.kind === 'circle' && (e.radius ?? 0) > 2);
    await A.previewFromCad({ id: face.id, p: edge.mid, normal: edge.normal ?? [0, 0, 1] });
    let tubes = 0;
    A.viewer.prims.traverse((o) => { if (o.geometry?.type === 'TubeGeometry') tubes++; });
    const fullOn = document.querySelector('[data-a="arcfull"]')?.classList.contains('on');
    const sweep = A.state.preview?.fit?.arcSweep ?? null;
    return { type: A.state.preview?.fit?.type, tubes, fullOn, sweep };
  });
  if (circle.type !== 'Kreis' || circle.tubes < 1 || !circle.fullOn || circle.sweep != null) fail('full circle is not the default preview ' + JSON.stringify(circle));
  await page.click('#fb-ok, #d-create-nom');
  await page.waitForFunction(() => window.__app.state.features.some((f) => f.type === 'Kreis'));
  const thin = await page.evaluate(() => {
    let tubes = 0, lines = 0;
    window.__app.viewer.prims.traverse((o) => {
      if (o.geometry?.type === 'TubeGeometry') tubes++;
      if (o.type === 'Line') lines++;
    });
    return { tubes, lines };
  });
  if (thin.tubes !== 0 || thin.lines < 1) fail('created circle kept the thick stroke ' + JSON.stringify(thin));

  const cyl = await page.evaluate(async () => {
    const A = window.__app;
    A.startFitMode('Zylinder', 'soll');
    const face = A.cad.faces.find((f) => f.geom?.type === 'Zylinder');
    await A.previewFromCad({ id: face.id, p: face.center, normal: face.geom.normal });
    return {
      trimmed: document.querySelector('[data-a="trimface"]')?.classList.contains('on') ?? false,
      untrimmed: !!document.querySelector('[data-a="trimfull"]'),
      half: !!document.querySelector('[data-a="shellhalf"]'),
      ids: A.state.preview?.cadIds?.length ?? 0,
    };
  });
  if (!cyl.trimmed || !cyl.untrimmed || cyl.half) fail('Trimmed is not the default ' + JSON.stringify(cyl));

  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  const slot = await page.evaluate(() => {
    const A = window.__app;
    A.startAnchor('Langloch');
    const g = A.viewer.model.geometry;
    const pos = g.getAttribute('position').array;
    const idx = g.index.array;
    const n = pos.length / 3;
    const pick = (i) => {
      const vi = i % n;
      let tri = 0;
      for (let t = 0; t < idx.length / 3; t++) if (idx[3 * t] === vi || idx[3 * t + 1] === vi || idx[3 * t + 2] === vi) { tri = t; break; }
      const p = [pos[3 * vi], pos[3 * vi + 1], pos[3 * vi + 2]];
      A.anchorPick({ tri, point: [p[0] + 0.02, p[1], p[2]], normal: [0, 0, 1] });
    };
    for (const i of [0, 90, 180, 270, 360]) pick(i);
    return { n: A.state.mode?.pts?.length ?? 0, type: A.state.preview?.fit?.type ?? '', guide: document.querySelector('#ctx-panel .cp-t')?.textContent || '' };
  });
  if (slot.n < 5 || slot.type !== 'Langloch' || !/first end arc/.test(slot.guide)) fail('5-point slot did not preview ' + JSON.stringify(slot));

  await page.click('[data-tab="merkmale"]');
  await page.click('#btn-align-open');
  await page.click('[data-pre="points"]');
  await page.waitForSelector('#align-split .split-div');
  const divider = await page.locator('#align-split .split-div').boundingBox();
  if (!divider || divider.width < 2) fail('split view has no center divider ' + JSON.stringify(divider));

  await page.evaluate(() => {
    const A = window.__app;
    A.alignAddPair([0, 0, 0], [5, 0, 0]);
    A.alignAddPair([10, 0, 0], [15, 0, 0]);
    A.alignAddPair([0, 10, 0], [5, 10, 0]);
  });
  await page.click('#dialog [data-solve]');
  await page.waitForFunction(() => /RMS/.test(document.querySelector('#dialog .align-rms')?.textContent || ''), null, { timeout: 20000 });
  const solved = await page.evaluate(() => {
    const note = document.querySelector('#dialog .align-rms')?.textContent || '';
    const rms = Number((note.match(/RMS\s+([0-9.]+)/) || [])[1]);
    const x = window.__app.viewer.model.geometry.getAttribute('position').array[0];
    return { rms, meshes: window.__app.splitScanMeshes(), x, active: window.__app.activeAlign };
  });
  if (!(solved.rms < 1) || solved.meshes !== 0 || solved.active === 0) fail('Solve doubled the mesh or missed the rigid move ' + JSON.stringify(solved));
  await page.click('#dialog [data-edit]');
  await page.waitForSelector('#align-split');
  const openCount = await page.evaluate(() => window.__app.splitScanMeshes());
  if (openCount !== 1) fail('split view does not hold one scan mesh ' + openCount);

  const again = await page.evaluate(() => {
    const A = window.__app;
    const g = A.viewer.model.geometry.getAttribute('position').array;
    const shown = [g[0], g[1], g[2]];
    A.alignPane('cad', [shown[0], shown[1], shown[2]]);
    A.alignPane('scan', shown);
    A.alignPane('scan', [shown[0] + 10, shown[1], shown[2]]);
    A.alignPane('cad', [shown[0] + 10, shown[1], shown[2]]);
    A.alignPane('cad', [shown[0], shown[1] + 10, shown[2]]);
    A.alignPane('scan', [shown[0], shown[1] + 10, shown[2]]);
    return { before: shown[0], pairs: A.alignments ? A.state : null };
  });
  await page.click('#dialog [data-solve]');
  await page.waitForFunction(() => {
    const note = document.querySelector('#dialog .align-rms')?.textContent || '';
    const rms = Number((note.match(/RMS\s+([0-9.]+)/) || [])[1]);
    return note.includes('N-point') && rms < 1;
  }, null, { timeout: 20000 });
  const stayed = await page.evaluate((before) => {
    const x = window.__app.viewer.model.geometry.getAttribute('position').array[0];
    return { x, dx: Math.abs(x - before), meshes: window.__app.splitScanMeshes() };
  }, again.before);
  if (stayed.dx > 0.5 || stayed.meshes !== 0) fail('N-point applied the alignment twice ' + JSON.stringify(stayed));

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('release0801: OK');
} finally {
  await browser.close();
  srv?.kill();
}
