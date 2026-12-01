// 2026.0.78: CAD nominal from a tiny STEP, and From points on the form demo.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini.stp', import.meta.url));
const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8862/';
  srv = spawn('npx', ['serve', '-l', '8862', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.cadOpen && window.__app.startFitMode);
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.faces?.length ?? 0) >= 6, null, { timeout: 180000 });
  await page.waitForFunction(() => document.querySelectorAll('.cad-face').length >= 6, null, { timeout: 20000 });
  const folder = await page.locator('.cad-folder').innerText();
  if (!/CAD:/.test(folder)) fail('CAD model is not under Reference: ' + folder);

  const prep = await page.evaluate(async () => {
    const A = window.__app;
    A.startFitMode('Ebene', 'soll');
    const face = A.cad.faces.slice().sort((a, b) => b.center[2] - a.center[2])[0];
    const p = face.geom?.loops?.[0]?.[0] ?? face.center;
    await A.previewFromCad({ id: face.id, p, normal: face.geom?.normal });
    const fit = A.state.preview?.fit;
    return {
      type: fit?.type ?? '',
      nz: fit?.normal?.[2] ?? 0,
      loops: A.state.preview?.loops?.[0]?.length ?? 0,
      role: A.state.preview?.role ?? '',
    };
  });
  if (prep.type !== 'Ebene' || Math.abs(prep.nz) < 0.99) fail('nominal preview is not the top plane ' + JSON.stringify(prep));
  if (prep.loops < 4) fail('nominal preview has no trimmed boundary ' + JSON.stringify(prep));
  if (prep.role !== 'soll') fail('preview is not a nominal');
  await page.waitForSelector('#fb-ok', { timeout: 10000 });
  await page.click('#fb-ok');
  await page.waitForFunction(() => window.__app.state.features.length === 1);
  const made = await page.evaluate(() => {
    const f = window.__app.state.features[0];
    const L = f.soll?.loops?.[0] ?? [];
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const p of L) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
    return { name: f.name, loops: L.length, dx: mx[0] - mn[0], dy: mx[1] - mn[1], dz: mx[2] - mn[2], soll: f.soll?.source ?? '' };
  });
  if (made.soll !== 'cad' || made.loops < 4) fail('created nominal lost its boundary ' + JSON.stringify(made));
  if (made.dx < 15 || made.dx > 25 || made.dy < 8 || made.dy > 14 || made.dz > 1) fail('boundary is not the box face ' + JSON.stringify(made));

  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.state.features.length === 0);
  if ((await page.evaluate(() => window.__app.cad.faces.length)) < 6) fail('undo removed the CAD model');
  await page.evaluate(() => document.querySelector('#q-redo').click());
  await page.waitForFunction(() => window.__app.state.features.length === 1 && window.__app.state.features[0].soll?.loops?.[0]?.length >= 4);
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.state.features.length === 0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    const A = window.__app;
    A.togglePanel('dialog', true);
    A.startFitMode('Ebene', 'soll');
    const face = A.cad.faces.slice().sort((a, b) => b.center[2] - a.center[2])[0];
    const p = face.geom?.loops?.[0]?.[0] ?? face.center;
    await A.previewFromCad({ id: face.id, p, normal: face.geom?.normal });
  });
  const phoneBtn = page.locator('#fb-ok');
  if (!(await phoneBtn.count())) fail('phone has no Create button for the nominal');
  await phoneBtn.click({ force: true });
  await page.waitForFunction(() => window.__app.state.features.length === 1);
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.state.features.length === 0);
  await page.setViewportSize({ width: 1400, height: 900 });

  await page.click('#btn-new');
  const discard = page.locator('#confirm-dlg [data-c="discard"]');
  if (await discard.count()) await discard.click();
  await page.waitForFunction(() => (window.__app.cad?.faces?.length ?? 0) === 0 && document.querySelectorAll('.cad-face').length === 0, null, { timeout: 10000 });

  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  const types = [
    ['Ebene', 3],
    ['Kreis', 3],
    ['Kugel', 4],
    ['Zylinder', 5],
  ];
  for (const [type, count] of types) {
    const got = await page.evaluate(({ type, count }) => {
      const A = window.__app;
      const g = A.viewer.model.geometry;
      const pos = g.getAttribute('position').array;
      const idx = g.index.array;
      const nrm = g.getAttribute('normal')?.array;
      const triN = idx.length / 3;
      const vert = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
      A.startAnchor(type);
      let found = null;
      const step = type === 'Zylinder' || type === 'Kugel' ? 5 : 13;
      const diag = A.state.data?.diag || 200;
      for (let ntry = 0; ntry < 180 && !found; ntry++) {
        const t = (ntry * step) % triN;
        A.state.mode.pts = []; A.state.mode.nrm = []; A.state.mode.vi = [];
        const used = [];
        for (let k = 0; k < count; k++) {
          const tri = (t + k * 19) % triN;
          const slot = k % 3;
          const i = idx[3 * tri + slot];
          if (used.includes(i)) continue;
          const p = vert(i);
          const j = idx[3 * tri + ((slot + 1) % 3)];
          const q = vert(j);
          const hit = [p[0] + (q[0] - p[0]) * 0.08, p[1] + (q[1] - p[1]) * 0.08, p[2] + (q[2] - p[2]) * 0.08];
          const normal = nrm ? [nrm[3 * i], nrm[3 * i + 1], nrm[3 * i + 2]] : [0, 0, 1];
          A.anchorPick({ tri, point: hit, normal });
          used.push(i);
        }
        if (A.state.mode.pts.length < count) continue;
        const vi = A.state.mode.vi[0];
        const sp = A.state.mode.pts[0];
        const vp = vert(vi);
        const gap = Math.hypot(sp[0] - vp[0], sp[1] - vp[1], sp[2] - vp[2]);
        if (gap > 1e-4) continue;
        const fit = A.state.preview?.fit;
        const radiusOk = fit?.radius == null || (fit.radius > 1e-4 && fit.radius < diag * 8);
        if (fit?.type === type && radiusOk) found = { n: A.state.mode.pts.length, gap, radius: fit.radius ?? null };
      }
      return { found, err: A.anchorError || '', title: document.querySelector('#ctx-panel .cp-t')?.textContent || '' };
    }, { type, count });
    if (!got.found) fail(type + ' did not snap and fit: ' + JSON.stringify(got));
    if (!got.title.includes(count + ' / ' + count)) fail(type + ' count is not shown: ' + got.title);
    if (type === 'Ebene') {
      const extra = await page.evaluate(() => {
        const A = window.__app;
        const g = A.viewer.model.geometry;
        const pos = g.getAttribute('position').array;
        const idx = g.index.array;
        const used = new Set(A.state.mode.vi);
        let i = 0;
        while (used.has(i) && i < pos.length / 3) i++;
        let tri = 0;
        for (let t = 0; t < idx.length / 3; t++) if (idx[3 * t] === i || idx[3 * t + 1] === i || idx[3 * t + 2] === i) { tri = t; break; }
        const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
        const before = A.state.mode.pts.length;
        A.anchorPick({ tri, point: p, normal: [0, 0, 1] });
        return { before, after: A.state.mode.pts.length, preview: A.state.preview?.fit?.type ?? '' };
      });
      if (extra.after !== extra.before + 1 || extra.preview !== 'Ebene') fail('extra vertex reset the picks ' + JSON.stringify(extra));
      await page.click('#cp-undo');
      const back = await page.evaluate(() => window.__app.state.mode.pts.length);
      if (back !== 3) fail('remove last point left ' + back);
    }
    await page.click('#cp-ok');
    await page.waitForFunction((n) => window.__app.state.features.length === n, types.indexOf(types.find((x) => x[0] === type)) + 1);
    const feat = await page.evaluate(() => {
      const f = window.__app.state.features.at(-1);
      return { type: f.type, method: f.method, points: f.indices?.length ?? -1, anchor: f.anchor?.pts?.length ?? 0 };
    });
    if (feat.type !== type || feat.method !== 'Anker' || feat.points !== 0 || feat.anchor < count) fail(type + ' was not created from the vertices ' + JSON.stringify(feat));
  }
  for (let i = types.length; i >= 1; i--) {
    await page.evaluate(() => document.querySelector('#q-undo').click());
    await page.waitForFunction((n) => window.__app.state.features.length === n, i - 1);
  }
  for (let i = 1; i <= types.length; i++) {
    await page.evaluate(() => document.querySelector('#q-redo').click());
    await page.waitForFunction((n) => window.__app.state.features.length === n, i);
  }
  const restored = await page.evaluate(() => window.__app.state.features.map((f) => f.type + ':' + f.method).join(','));
  if (restored !== 'Ebene:Anker,Kreis:Anker,Kugel:Anker,Zylinder:Anker') fail('redo did not restore the four features ' + restored);

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('release078: OK');
} finally {
  await browser.close();
  srv?.kill();
}
