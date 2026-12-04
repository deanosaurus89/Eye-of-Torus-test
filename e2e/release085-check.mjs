// 2026.0.85: color-map swap, scales, controls entry, properties dialog.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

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

  const held = await page.evaluate(async () => {
    const A = window.__app;
    const maps = A.colorMaps();
    maps.length = 0;
    maps.push({ id: 1, name: 'Color map 1', visible: true, maxDist: 3, tol: 0.1, vmin: -1, vmax: 1, scale: 'classic', dist: new Float32Array([0.2, 0.4]) });
    const before = maps[0].dist[0];
    const p = A.recomputeColorMaps();
    await new Promise((r) => setTimeout(r, 0));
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
