// 2026.0.79: Pick on model visibility, a wrapping Create row, a full CAD cylinder,
// the CAD triangle overlay, and an Alignment that undo can put back.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8864/';
  srv = spawn('npx', ['serve', '-l', '8864', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.startFitMode && window.__app.startAnchor);
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  const hidden = await page.evaluate(() => {
    const A = window.__app;
    const see = (type) => { A.startFitMode(type, 'ist'); return !!document.querySelector('[data-a="pickmodel"]'); };
    return { auto: see('auto'), free: see('Freiformfläche'), plane: see('Ebene'), slot: see('Langloch'), poly: see('Linienzug') };
  });
  if (hidden.auto || hidden.free) fail('Pick on model is shown for Auto or Freeform ' + JSON.stringify(hidden));
  if (!hidden.plane || !hidden.slot || !hidden.poly) fail('Pick on model is missing ' + JSON.stringify(hidden));

  const region = await page.evaluate(() => {
    const A = window.__app;
    A.startFitMode('Ebene', 'ist');
    const b = document.querySelector('#dialog [data-a="unregion"]');
    if (!b) return { missing: true };
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = b.getBoundingClientRect();
    const dlg = document.querySelector('#dialog').getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      w: r.width, h: r.height,
      inside: r.left >= dlg.left - 2 && r.right <= dlg.right + 2 && r.top >= dlg.top - 2 && r.bottom <= dlg.bottom + 2,
      clickable: !!hit && (hit === b || b.contains(hit)),
    };
  });
  if (region.missing || region.w < 8 || !region.inside || !region.clickable) fail('Region is not fully clickable ' + JSON.stringify(region));

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => {
    const A = window.__app;
    A.togglePanel('dialog', true);
    A.startFitMode('Ebene', 'ist');
    const b = document.querySelector('#dialog [data-a="unregion"]');
    if (!b) return { missing: true };
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = b.getBoundingClientRect();
    const dlg = document.querySelector('#dialog').getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 8), r.top + r.height / 2);
    return {
      w: r.width,
      inside: r.width > 8 && r.right <= dlg.right + 2 && r.left >= dlg.left - 2 && r.bottom <= window.innerHeight + 2,
      clickable: !!hit && (hit === b || b.contains(hit)),
    };
  });
  if (phone.missing || !phone.inside || !phone.clickable) fail('Region is cut off on a phone width ' + JSON.stringify(phone));
  await page.setViewportSize({ width: 1400, height: 900 });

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
    for (const i of [0, 80, 160, 240, 320, 400]) pick(i);
    return { n: A.state.mode?.pts?.length ?? 0, type: A.state.preview?.fit?.type ?? '', guide: document.querySelector('#ctx-panel .cp-t')?.textContent || '' };
  });
  if (slot.n < 6 || slot.type !== 'Langloch') fail('slot picks did not build a slot ' + JSON.stringify(slot));
  if (!/straight side|end arc/.test(slot.guide)) fail('slot guidance is missing ' + slot.guide);
  await page.click('#cp-ok');
  await page.waitForFunction(() => window.__app.state.features.some((f) => f.type === 'Langloch' && f.method === 'Anker'));

  const poly = await page.evaluate(() => {
    const A = window.__app;
    A.startAnchor('Linienzug');
    const g = A.viewer.model.geometry;
    const pos = g.getAttribute('position').array;
    const idx = g.index.array;
    const n = pos.length / 3;
    for (const i of [10, 90, 170, 250]) {
      const vi = i % n;
      let tri = 0;
      for (let t = 0; t < idx.length / 3; t++) if (idx[3 * t] === vi || idx[3 * t + 1] === vi || idx[3 * t + 2] === vi) { tri = t; break; }
      const p = [pos[3 * vi], pos[3 * vi + 1], pos[3 * vi + 2]];
      A.anchorPick({ tri, point: [p[0] + 0.02, p[1], p[2]], normal: [0, 0, 1] });
    }
    return { n: A.state.mode?.pts?.length ?? 0, type: A.state.preview?.fit?.type ?? '', pts: A.state.preview?.fit?.pts?.length ?? 0, guide: document.querySelector('#ctx-panel .cp-t')?.textContent || '' };
  });
  if (poly.n < 2 || poly.type !== 'Linienzug' || poly.pts < 2) fail('polyline picks did not chain ' + JSON.stringify(poly));
  if (!/Finish|in order/.test(poly.guide)) fail('polyline guidance is missing ' + poly.guide);
  await page.click('#cp-ok');
  await page.waitForFunction(() => window.__app.state.features.some((f) => f.type === 'Linienzug'));

  const moved = await page.evaluate(async () => {
    const A = window.__app;
    const slotF = A.state.features.find((f) => f.type === 'Langloch');
    const before = slotF.ist.fit.center.slice();
    const src = [[0, 0, 0], [10, 0, 0], [0, 10, 0]];
    await A.alignFromPairs(src.map((p) => ({ mesh: p, cad: [p[0] + 5, p[1], p[2]] })));
    const after = A.state.features.find((f) => f.type === 'Langloch').ist.fit.center.slice();
    const tree = document.querySelector('#tree')?.textContent || '';
    return { before, after, active: A.activeAlign, n: A.alignments.length, tree: /Alignments/.test(tree) && /Original/.test(tree) && /Beta/.test(tree) };
  });
  if (!moved.tree) fail('Alignments is not in the tree');
  if (moved.n < 1 || moved.active === 0) fail('alignment was not activated ' + JSON.stringify(moved));
  if (Math.abs(moved.after[0] - moved.before[0] - 5) > 0.05) fail('measured slot did not move with the mesh ' + JSON.stringify(moved));
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.activeAlign === 0 && window.__app.alignments.length === 0);
  const back = await page.evaluate(() => window.__app.state.features.find((f) => f.type === 'Langloch').ist.fit.center[0]);
  if (Math.abs(back - moved.before[0]) > 0.05) fail('undo did not restore the mesh feature ' + back);

  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  const cyl = await page.evaluate(async () => {
    const A = window.__app;
    A.startFitMode('Zylinder', 'soll');
    const face = A.cad.faces.find((f) => f.geom?.type === 'Zylinder' && Math.abs((f.geom.radius ?? 0) - 8) < 0.5);
    if (!face) return { missing: true };
    await A.previewFromCad({ id: face.id, p: face.center, normal: face.geom.normal });
    const fit = A.state.preview?.fit;
    const got = { type: fit?.type, length: fit?.length ?? 0, ids: A.state.preview?.cadIds?.length ?? 0 };
    const nominal = { auto: false, plane: false };
    A.startFitMode('auto', 'soll');
    nominal.auto = !!document.querySelector('[data-a="pickmodel"]');
    A.startFitMode('Ebene', 'soll');
    nominal.plane = !!document.querySelector('[data-a="pickmodel"]');
    return { ...got, nominal };
  });
  if (cyl.missing || cyl.type !== 'Zylinder' || cyl.length < 16 || cyl.length > 24) fail('one click did not take the whole cylinder ' + JSON.stringify(cyl));
  if (cyl.nominal.auto || !cyl.nominal.plane) fail('nominal Pick on model visibility ' + JSON.stringify(cyl.nominal));
  const cadPoly = await page.evaluate(() => {
    const A = window.__app;
    A.startAnchor('Linienzug', 'cad');
    const face = A.cad.faces.find((f) => f.geom?.edges?.some((e) => e.kind === 'circle'));
    const edge = face?.geom?.edges?.find((e) => e.kind === 'circle' && (e.radius ?? 0) > 1);
    if (!edge?.center) return { missing: true };
    const c = edge.center, r = edge.radius, nrm = edge.normal ?? [0, 0, 1];
    A.anchorPickCad({ id: face.id, p: [c[0] + r, c[1], c[2]], normal: nrm });
    A.anchorPickCad({ id: face.id, p: [c[0], c[1] + r, c[2]], normal: nrm });
    return { n: A.state.mode?.pts?.length ?? 0, type: A.state.preview?.fit?.type ?? '' };
  });
  if (cadPoly.missing || cadPoly.n < 2 || cadPoly.type !== 'Linienzug') fail('CAD polyline did not follow the edge ' + JSON.stringify(cadPoly));

  await page.click('[data-tab="ansicht"]');
  const off = await page.evaluate(() => document.querySelector('#btn-cad-mesh')?.classList.contains('on'));
  if (off) fail('CAD mesh overlay starts on');
  await page.click('#btn-cad-mesh');
  await page.click('#view-gear .vg-btn');
  const on = await page.evaluate(() => ({
    ribbon: document.querySelector('#btn-cad-mesh')?.classList.contains('on'),
    gear: document.querySelector('#view-gear [data-vg="cadmesh"]')?.classList.contains('on'),
  }));
  if (!on.ribbon || !on.gear) fail('CAD mesh toggle did not light both switches ' + JSON.stringify(on));
  await page.click('#view-gear [data-vg="cadmesh"]');
  const off2 = await page.evaluate(() => ({
    ribbon: document.querySelector('#btn-cad-mesh')?.classList.contains('on'),
    gear: document.querySelector('#view-gear [data-vg="cadmesh"]')?.classList.contains('on'),
  }));
  if (off2.ribbon || off2.gear) fail('gear did not turn the CAD mesh off ' + JSON.stringify(off2));

  await page.click('button.tab[data-tab="merkmale"]');
  const tab = await page.locator('.panel[data-tab="merkmale"]').innerText();
  if (!/Alignment/i.test(tab) || !/Beta/i.test(tab)) fail('Alignment on Start is not marked Beta: ' + tab.slice(0, 200));

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('release079: OK');
} finally {
  await browser.close();
  srv?.kill();
}
