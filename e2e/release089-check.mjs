// 2026.0.89: Alignment tab, best-fit subsampling, coordinate cursor, best fit stays clickable.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const STL = fileURLToPath(new URL('../public/samples/formdemo.stl.gz', import.meta.url));
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://127.0.0.1:8892/';
  srv = spawn('npx', ['serve', '-l', '8892', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail(e.stack || String(e)));

try {
  await page.goto(BASE + '?nodemo');
  await page.waitForFunction(() => window.__app?.renderAll);
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await page.waitForFunction(() => (window.__app.state.data?.triCount ?? 0) > 100, null, { timeout: 180000 });
  await page.evaluate(() => document.querySelector('#whatsnew')?.remove());

  await page.click('[data-tab="align"]');
  for (const name of ['open', 'auto', 'points', 'best', 'frame', 'feat', 'orig']) {
    const n = await page.locator(`[data-tab="align"] [data-align="${name}"]`).count();
    if (n !== 1) fail('alignment tab missing ' + name);
  }
  const start = await page.locator('#btn-align-open').count();
  if (start !== 1) fail('Start ribbon lost Alignment');

  await page.click('[data-align="open"]');
  await page.waitForSelector('#dialog [data-icp]');
  const sample = await page.locator('#dialog [data-k="sample"]').inputValue();
  if (sample !== '100') fail('subsampling default is ' + sample);
  const label = await page.locator('#dialog [data-k="sample"] option:checked').textContent();
  if (!/100 %/.test(label || '')) fail('subsampling label ' + label);
  const opts = await page.locator('#dialog [data-k="sample"] option').allTextContents();
  for (const need of ['50 %', '25 %', '10 %', '1 %']) {
    if (!opts.some((t) => t.trim() === need)) fail('subsampling missing ' + need + ' in ' + opts.join('|'));
  }

  await page.click('[data-tab="nuetz"]');
  await page.evaluate(() => window.__app.renderAll());
  const still = await page.locator('#dialog [data-icp]').count();
  if (still !== 1) fail('Run best fit disappeared while Alignment is open');
  await page.click('#dialog [data-icp]', { timeout: 5000 });
  await page.waitForFunction(() => /Best-fit|mesh|CAD|Need/.test((document.querySelector('#toast')?.textContent || '') + (document.querySelector('#dialog .align-rms')?.textContent || '') + (document.querySelector('#status')?.textContent || '')), null, { timeout: 30000 });

  await page.click('[data-tab="ansicht"]');
  await page.click('#btn-coord-cursor');
  const on = await page.locator('#btn-coord-cursor').evaluate((el) => el.classList.contains('on'));
  if (!on) fail('coordinate cursor did not toggle');
  await page.click('#btn-coord-normal');
  const nOn = await page.locator('#btn-coord-normal').evaluate((el) => el.classList.contains('on'));
  if (!nOn) fail('cursor normal did not toggle');
  const box = await page.locator('#scene canvas').boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(100);
  const text = await page.locator('#coord-cursor').textContent().catch(() => '');
  if (text && !/X .+Y .+Z .+mm/.test(text)) fail('cursor text ' + text);

  if (!process.exitCode) console.log('release089: OK');
} finally {
  await browser.close();
  srv?.kill();
}
