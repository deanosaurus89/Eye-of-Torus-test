// 2026.0.77: create a feature, undo it, redo it.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { requireFixture } from './fixture-path.mjs';

const STL = requireFixture('beispielteil.stl.gz');
let BASE = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
let srv = null;
if (!BASE) {
  BASE = 'http://localhost:8844/';
  srv = spawn('npx', ['serve', '-l', '8844', 'dist'], { stdio: 'ignore' });
  await sleep(2500);
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
try {
  await page.goto(BASE + '?nodemo');
  await page.setInputFiles('#file', STL);
  await page.waitForSelector('#unit-dlg', { timeout: 180000 });
  await page.click('#unit-dlg [data-ok]');
  await sleep(1500);
  const created = await page.evaluate(() => {
    const A = window.__app;
    A.state.preview = {
      fit: { type: 'Ebene', center: [0, 0, 10], normal: [0, 0, 1], rms: 0, form: 0.01, maxPos: 0.01, maxNeg: -0.01, n: 3 },
      indices: new Uint32Array([0, 1, 2]), candidates: [], method: 'Klick',
    };
    A.commitPreview();
    const undo = document.querySelector('#q-undo');
    return { n: A.state.features.length, name: A.state.features.at(-1)?.name, title: undo?.title ?? '', disabled: !!undo?.disabled };
  });
  if (created.n < 1) fail('feature was not created');
  if (created.disabled) fail('undo stayed disabled');
  if (!String(created.title).startsWith('Undo:')) fail('undo tooltip ' + created.title);
  await page.click('#q-undo');
  await sleep(200);
  const undone = await page.evaluate(() => ({ n: window.__app.state.features.length, redo: document.querySelector('#q-redo')?.disabled }));
  if (undone.n !== created.n - 1) fail('undo did not remove the feature ' + undone.n);
  if (undone.redo) fail('redo stayed disabled');
  await page.click('#q-redo');
  await sleep(200);
  const redone = await page.evaluate(() => window.__app.state.features.length);
  if (redone !== created.n) fail('redo did not restore the feature ' + redone);
  const field = await page.evaluate(() => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    return document.activeElement === input;
  });
  if (!field) fail('could not focus a text field');
  await page.keyboard.press('Control+z');
  await sleep(150);
  const kept = await page.evaluate(() => window.__app.state.features.length);
  if (kept !== created.n) fail('Ctrl+Z inside a text field undid the feature');
  if (errors.length) fail(errors.join(' | '));
  else console.log('undo-check: OK');
} finally {
  await browser.close();
  srv?.kill();
}
