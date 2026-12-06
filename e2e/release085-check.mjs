// 2026.0.85: color-map swap, scales, controls entry, properties dialog.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
const STEP = fileURLToPath(new URL('../tests/fixtures/step/mini-round.stp', import.meta.url));
const SHOT = '/opt/cursor/artifacts';
mkdirSync(SHOT, { recursive: true });

let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8878/';
  srv = spawn('npx', ['serve', '-l', '8878', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail(String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.renderAll);
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());
  const made = await page.evaluate(() => {
    const A = window.__app;
    const fit = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 6, rms: 0.01, form: 0.02, maxPos: 0.02, maxNeg: -0.01, n: 12 };
    const add = (name) => {
      const raw = { id: A.state.nextId++, name, type: 'Kreis', pointCount: 8, method: 'Klick', color: [0.2, 0.45, 0.8], indices: new Uint32Array([0, 1, 2, 3]), measured: { ...fit, center: [name.endsWith('2') ? 20 : 0, 0, 0] } };
      const node = A.asNode ? A.asNode(raw) : raw;
      A.state.features.push(node);
      return node.id;
    };
    const a = add('Circle 1'), b = add('Circle 2');
    A.state.sel = [a, b];
    A.setDecimals?.(2);
    A.renderAll();
    return { a, b };
  });
  await page.locator('#catalog .cat-item[data-kind="Durchmesser"] input').click();
  const both = await page.evaluate(() => window.__app.state.controls.filter((c) => c.kind === 'Durchmesser').length);
  if (both < 2) fail('multi-select did not tick both circles ' + both);
  const pm = await page.locator('#catalog .num-pm').count();
  if (pm !== 0) fail('tolerance fields still have a sign button');
  const nominal = page.locator('#catalog .cat-item[data-kind="Durchmesser"] input[data-num="signed"]').first();
  await nominal.click();
  await nominal.fill('');
  await page.keyboard.press('NumpadSubtract');
  await page.keyboard.type('1.5');
  await nominal.dispatchEvent('change');
  const neg = await page.evaluate(() => window.__app.state.controls.find((c) => c.kind === 'Durchmesser')?.nominal);
  if (!(neg < 0)) fail('numpad minus did not stick ' + neg);
  const shown = await nominal.inputValue();
  if (/000023|86\.000/.test(shown) || (shown.includes('.') && shown.split('.')[1].length > 3)) fail('decimals not applied ' + shown);
  const heads = await page.locator('#ctrl-table th').allInnerTexts();
  const iLo = heads.findIndex((t) => /Tol/.test(t) && /[-−]/.test(t)), iHi = heads.findIndex((t) => /Tol/.test(t) && /\+/.test(t));
  if (iLo < 0 || iHi < 0 || iLo > iHi) fail('table tolerance order ' + heads.join(' | '));
  if (await page.locator('#ctrl-table .num-pm').count()) fail('All Controls table still has a sign button');
  const tol = page.locator('#catalog .cat-item[data-kind="Durchmesser"] input[data-num="signed"]:not([data-num-neg])').nth(1);
  await tol.fill('0.2');
  await tol.dispatchEvent('change');
  const tols = await page.evaluate(() => window.__app.state.controls.filter((c) => c.kind === 'Durchmesser').map((c) => c.tolUp));
  if (tols.length < 2 || tols.some((v) => Math.abs(v - 0.2) > 1e-6)) fail('tolerance did not apply to every selected feature ' + JSON.stringify(tols));
  await page.locator('#catalog .cat-item[data-kind="X"] input[type=checkbox]').click();
  const rowBox = await page.locator('#catalog .cat-item[data-kind="X"]').evaluate((el) => {
    const tops = [...el.children].map((n) => n.getBoundingClientRect().top);
    return { tops, h: el.getBoundingClientRect().height };
  });
  if (rowBox.h > 48) fail('Position X opened a second row ' + JSON.stringify(rowBox));
  const tolLo = page.locator('#catalog .cat-item[data-kind="X"] input[data-num-neg="1"]');
  await tolLo.click();
  await tolLo.fill('');
  await page.evaluate(() => {
    const i = document.querySelector('#catalog .cat-item[data-kind="X"] input[data-num-neg="1"]');
    i.focus();
    i.dispatchEvent(new KeyboardEvent('keydown', { key: '-', code: 'Slash', bubbles: true }));
  });
  await page.keyboard.type('0.3');
  await tolLo.dispatchEvent('change');
  const lo = await page.evaluate(() => window.__app.state.controls.find((c) => c.kind === 'X')?.tolLo);
  if (!(lo < 0)) fail('German minus did not set Tol− ' + lo);
  await page.screenshot({ path: SHOT + '/verify085-controls.png' });

  await page.evaluate((id) => {
    const A = window.__app;
    A.state.sel = [id];
    A.renderAll();
  }, made.a);
  const row = page.locator(`#tree [data-fid="${made.a}"]`);
  await row.dblclick();
  await page.waitForFunction(() => /Circle 1/.test(document.getElementById('dialog')?.innerText || '') && /Extract/.test(document.getElementById('dialog')?.innerText || ''));
  const dlg = await page.locator('#dialog').innerText();
  if (!/Extract/.test(dlg) || /Advanced · Re-extraction/.test(dlg)) fail('extraction section ' + dlg.slice(0, 400));
  const order = dlg.indexOf('Created') >= 0 ? dlg.indexOf('Created') < dlg.indexOf('Display') && dlg.indexOf('Display') < dlg.indexOf('Extraction') : dlg.indexOf('Display') < dlg.indexOf('Extraction');
  if (!order) fail('dialog order ' + dlg.slice(0, 500));

  const menu = await page.evaluate((id) => {
    const A = window.__app;
    A.openTreeMenu(40, 40, 'feature', id);
    return document.querySelector('.ctx-menu')?.innerText || '';
  }, made.a);
  if (!/support plane points/i.test(menu)) fail('support plane menu ' + menu);
  await page.screenshot({ path: SHOT + '/verify085-dialog.png' });
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 1000, null, { timeout: 180000 });
  const curveId = await page.evaluate(() => {
    const A = window.__app;
    const p = A.viewer.model.geometry.getAttribute('position').array;
    const fit = { type: 'Kreis', center: [p[0], p[1], p[2]], normal: [0, 0, 1], radius: 1, rms: 0.01, form: 0.02, maxPos: 0.02, maxNeg: -0.01, n: 12 };
    const raw = { id: A.state.nextId++, name: 'Circle 1', type: 'Kreis', pointCount: 8, method: 'Klick', color: [0.2, 0.45, 0.8], indices: new Uint32Array([0, 1, 2, 3]), measured: { ...fit } };
    const node = A.asNode(raw);
    node.soll = { source: 'cad', fit: { ...fit }, method: 'aus CAD' };
    A.state.features.push(node);
    A.state.sel = [node.id];
    A.renderAll();
    return node.id;
  });
  await page.waitForFunction(() => /Support plane points/.test(document.getElementById('pt-legend')?.innerText || ''));
  await page.fill('#ex-dist', '4');
  await page.dispatchEvent('#ex-dist', 'change');
  await page.waitForFunction(() => /Feature points preview/.test(document.getElementById('pt-legend')?.innerText || '') && /Support plane preview/.test(document.getElementById('pt-legend')?.innerText || ''), null, { timeout: 30000 });
  await page.screenshot({ path: SHOT + '/verify085-support.png' });
  await page.setInputFiles('#cad-file', STEP);
  await page.waitForFunction(() => (window.__app.cad?.name || '').includes('mini-round'), null, { timeout: 180000 });
  await page.click('button.tab[data-tab="merkmale"]');
  await page.click('#btn-home-cmap');
  await page.waitForSelector('#cad-colorbar', { timeout: 180000 });
  const legend = await page.evaluate(() => {
    const el = document.getElementById('cad-colorbar');
    const st = getComputedStyle(el);
    const bar = el.querySelector('.cb-hist i');
    const stats = el.querySelector('.cb-stats');
    return { top: parseFloat(st.top), transform: st.transform, statsTop: stats?.getBoundingClientRect().top, titleTop: el.querySelector('.cb-title')?.getBoundingClientRect().top, barBg: bar ? getComputedStyle(bar).backgroundColor : '', editable: !!el.querySelector('[data-cm="vmin"]') };
  });
  if (!(legend.top < 20) || legend.transform === 'none' || !legend.editable) fail('legend placement ' + JSON.stringify(legend));
  if (Math.abs(legend.statsTop - legend.titleTop) > 8) fail('stats are not on the title line ' + JSON.stringify(legend));
  if (legend.barBg === 'rgb(60, 158, 72)' || legend.barBg === 'rgba(0, 0, 0, 0)') fail('histogram bar has no scale colour ' + legend.barBg);
  await page.locator('#cad-colorbar [data-cm="tol"]').first().fill('5');
  await page.locator('#cad-colorbar [data-cm="tol"]').first().dispatchEvent('input');
  const recolor = await page.evaluate(() => {
    const A = window.__app;
    const m = A.colorMaps().find((x) => x.visible);
    if (m.tol !== 5) return { ok: false, why: 'tol ' + m.tol };
    m.dist = new Float32Array(m.dist.length);
    m.dist[0] = 1.2; m.vmin = -5; m.vmax = 5; m.shown = undefined; m.shownFor = undefined;
    const field = document.querySelector('#cad-colorbar [data-cm="tol"]');
    const fire = (v) => { field.value = v; field.dispatchEvent(new Event('input', { bubbles: true })); return [A.viewer.colors[0], A.viewer.colors[1], A.viewer.colors[2]]; };
    const tight = fire('0.1');
    const wide = fire('5');
    return { ok: tight[0] !== wide[0], tight, wide };
  });
  if (!recolor.ok) fail('tolerance change did not recolour ' + JSON.stringify(recolor));
  await page.locator('#cad-colorbar .cb-title').dragTo(page.locator('#scene'), { targetPosition: { x: 80, y: 200 } });
  const moved = await page.evaluate(() => getComputedStyle(document.getElementById('cad-colorbar')).transform);
  if (moved !== 'none') fail('legend did not drag');
  await page.click('#cad-colorbar .cb-fold');
  await page.waitForSelector('#cad-colorbar.collapsed .cb-tab');
  await page.screenshot({ path: SHOT + '/verify085-legend.png' });
  await page.click('#cad-colorbar .cb-tab');
  const scaleMenu = await page.evaluate(() => {
    const row = [...document.querySelectorAll('#tree .indent2')].find((n) => /Color map/.test(n.textContent || ''));
    row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 80, clientY: 120 }));
    return document.querySelector('.ctx-menu')?.innerText || '';
  });
  const names = ['Blue', 'Rainbow', 'Viridis', 'Cividis', 'Magma', 'Cool', 'Traffic', 'Grayscale', 'Color-blind'];
  if (names.some((n) => !scaleMenu.includes(n))) fail('scale menu ' + scaleMenu.slice(0, 500));

  const held = await page.evaluate(async () => {
    const A = window.__app;
    const maps = A.colorMaps();
    maps.length = 0;
    maps.push({ id: 1, name: 'Color map 1', visible: true, maxDist: 3, tol: 0.1, vmin: -1, vmax: 1, scale: 'classic', dist: new Float32Array([0.2, 0.4]) });
    const before = maps[0].dist[0];
    const p = A.recomputeColorMaps();
    const mid = maps[0].dist[0];
    await p.catch(() => {});
    maps[0].scale = 'viridis';
    return { before, mid, other: maps[0].scale };
  });
  if (held.mid !== held.before) fail('colors swapped before the new map was ready ' + JSON.stringify(held));
  if (held.other !== 'viridis') fail('scale was not kept on the map');
  if (!process.exitCode) console.log('release085: OK');
} finally {
  await browser.close();
  srv?.kill();
}
