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
  await page.evaluate(() => window.__app.startFitMode('Ebene', 'soll'));
  const nominalBtn = await page.evaluate(() => {
    const b = document.querySelector('[data-a="pickmodel"]');
    return { text: (b?.textContent || '').trim(), beside: !!b?.parentElement?.querySelector('[data-a="click"]') };
  });
  if (nominalBtn.text !== 'Pick on model' || !nominalBtn.beside) fail('Pick on model is not next to Smart Detect in Nominal Create ' + JSON.stringify(nominalBtn));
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

  const ROUND = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
  await page.setInputFiles('#cad-file', ROUND);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  const cadPick = await page.evaluate(() => {
    const A = window.__app;
    const withR = (r, zTest) => A.cad.faces.find((f) => zTest(f.center[2]) && f.geom?.edges?.some((e) => e.kind === 'circle' && Math.abs((e.radius ?? 0) - r) < 0.4));
    const cap = withR(8, (z) => z > 15);
    if (!cap) return { missing: A.cad.faces.map((f) => ({ t: f.type, c: f.center, edges: (f.geom?.edges ?? []).map((e) => e.kind + ':' + (e.radius ?? '')) })) };
    A.startAnchor('Kreis', 'cad');
    for (const p of [[8.4, 0.15, 20.15], [0.2, 8.5, 19.85], [-8.3, -0.2, 20.1]]) A.anchorPickCad({ id: cap.id, p, normal: [0, 0, 1] });
    const circle = A.state.preview?.fit;
    A.anchorCommit();
    const bot = withR(8, (z) => z < 2);
    A.startAnchor('Zylinder', 'cad');
    for (const p of [[8.4, 0.2, 0.4], [0.3, 8.5, -0.2], [-7.6, 1, 0.3]]) A.anchorPickCad({ id: bot.id, p, normal: [0, 0, 1] });
    A.anchorPickCad({ id: cap.id, p: [0.4, 0.2, 20.2], normal: [0, 0, 1] });
    const cyl = A.state.preview?.fit;
    A.anchorCommit();
    const coneBase = withR(10, (z) => z < 2);
    A.startAnchor('Kegel', 'cad');
    for (const p of [[10.6, 0.3, 0.3], [0.4, 10.8, -0.2], [-10.2, 0.6, 0.2]]) A.anchorPickCad({ id: coneBase.id, p, normal: [0, 0, 1] });
    A.anchorPickCad({ id: coneBase.id, p: [4, 0, 16], normal: [0, 0, 1] });
    const cone = A.state.preview?.fit;
    A.anchorCommit();
    return {
      r: circle?.radius ?? 0,
      cylR: cyl?.radius ?? 0,
      cylL: cyl?.length ?? 0,
      coneA: cone?.halfAngle ?? 0,
      n: A.state.features.length,
      faces: A.cad.faces.map((f) => f.type + '@' + f.center.map((v) => v.toFixed(1)).join(',')).join(' | '),
    };
  });
  if (cadPick.missing) fail('cylinder edge was not found ' + JSON.stringify(cadPick.missing));
  if (Math.abs(cadPick.r - 8) > 0.15) fail('CAD circle did not snap to the edge ' + JSON.stringify(cadPick));
  if (Math.abs(cadPick.cylR - 8) > 0.15 || Math.abs(cadPick.cylL - 20) > 0.5) fail('CAD cylinder 3+1 failed ' + JSON.stringify(cadPick));
  if (!(cadPick.coneA > 0.2)) fail('CAD cone 3+1 failed ' + JSON.stringify(cadPick));
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.evaluate(() => document.querySelector('#q-undo').click());
  await page.waitForFunction(() => window.__app.state.features.length === 0);

  await page.click('#btn-new');
  const discard = page.locator('#confirm-dlg [data-c="discard"]');
  if (await discard.count()) await discard.click();
  await page.waitForFunction(() => (window.__app.cad?.faces?.length ?? 0) === 0 && document.querySelectorAll('.cad-face').length === 0, null, { timeout: 10000 });

  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  await page.evaluate(() => window.__app.startFitMode('Ebene', 'ist'));
  const measuredBtn = await page.evaluate(() => {
    const b = document.querySelector('[data-a="pickmodel"]');
    return { text: (b?.textContent || '').trim(), beside: !!b?.parentElement?.querySelector('[data-a="click"]') };
  });
  if (measuredBtn.text !== 'Pick on model' || !measuredBtn.beside) fail('Pick on model is not next to Smart Detect in Measured Create ' + JSON.stringify(measuredBtn));

  const types = [
    ['Ebene', 3],
    ['Kreis', 3],
    ['Kugel', 4],
    ['Zylinder', 4],
    ['Kegel', 4],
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
        const shapeOk = type !== 'Kegel' || (fit?.halfAngle ?? 0) > 0.05;
        const lengthOk = type !== 'Zylinder' || (fit?.length ?? 0) > 0.2;
        if (fit?.type === type && radiusOk && shapeOk && lengthOk) found = { n: A.state.mode.pts.length, gap, radius: fit.radius ?? null };
      }
      return { found, err: A.anchorError || '', title: document.querySelector('#ctx-panel .cp-t')?.textContent || '' };
    }, { type, count });
    if (!got.found) fail(type + ' did not snap and fit: ' + JSON.stringify(got));
    const phrase = { Ebene: '3/3', Kreis: '3/3', Kugel: '4/4', Zylinder: '1 point for the length', Kegel: 'second radius' }[type];
    if (!got.title.includes(phrase)) fail(type + ' guidance is not shown: ' + got.title);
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
  if (restored !== 'Ebene:Anker,Kreis:Anker,Kugel:Anker,Zylinder:Anker,Kegel:Anker') fail('redo did not restore the picked features ' + restored);

  if (errors.length) fail(errors.join(' | '));
  else if (!process.exitCode) console.log('release078: OK');
} finally {
  await browser.close();
  srv?.kill();
}
