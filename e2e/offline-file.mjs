// Open the offline HTML from file:// with no server. No network, a sample, a plane, the Quickstart.
// node e2e/offline-file.mjs [path-to-html]
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { assertQuickstartScrolls } from './quickstart-scroll.mjs';

const file = process.argv[2] || '/tmp/mw-offline-with/Eye-of-Torus-0.71-offline.html';
if (!existsSync(file)) { console.error('missing ' + file); process.exit(1); }
const url = 'file://' + file;
const bad = [];
const fail = (m) => { bad.push(m); console.error('FAIL:', m); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => fail('page error ' + e));
page.on('console', (m) => { if (m.type() === 'error') fail('console ' + m.text()); });
page.on('request', (req) => {
  const u = req.url();
  if (u === url || u.startsWith('blob:') || u.startsWith('data:')) return;
  fail('request ' + u);
});

try {
  await page.goto(url);
  await page.waitForFunction(() => /triangles/.test(document.getElementById('statusbar')?.textContent || ''), null, { timeout: 120000 });
  await page.click('#btn-sample');
  await page.waitForSelector('.sample-card[data-key="formdemo"]', { timeout: 10000 });
  const note = await page.locator('#sample-dialog').innerText();
  if (!note.includes('temporarily unavailable')) fail('CAD note missing from the sample dialog');
  await page.click('#sd-close');
  const plane = await page.evaluate(async () => {
    const A = window.__app, v = A.viewer;
    const r = v.renderer.domElement.getBoundingClientRect();
    A.startFitMode('Ebene');
    const h = v.pick(r.left + r.width / 2, r.top + r.height / 2);
    if (!h) return 'no hit';
    await A.previewByClick(h);
    if (!A.state.preview) return 'no preview';
    A.commitPreview();
    const f = A.state.features.at(-1);
    return f && f.type === 'Ebene' && f.pointCount > 3 ? 'ok' : 'bad feature';
  });
  if (plane !== 'ok') fail('plane was not created: ' + plane);
  const confirm = page.locator('#confirm-dlg [data-c="cancel"]');
  if (await confirm.count()) await confirm.click();
  const popupPromise = page.waitForEvent('popup');
  await page.click('#btn-quickstart');
  const popup = await popupPromise;
  await popup.waitForSelector('#qs-1', { timeout: 10000 });
  const cadCard = await page.locator('.sample-card[data-key="cadsample"]').count();
  if (cadCard) fail('the offline build still lists the CAD sample');
  const img = await popup.evaluate(() => {
    const el = document.querySelector('img');
    return el ? { src: el.src.slice(0, 30), w: el.naturalWidth, complete: el.complete } : null;
  });
  if (!img || !img.src.startsWith('data:') || img.w < 50) fail('quickstart image did not load: ' + JSON.stringify(img));
  await assertQuickstartScrolls(popup);
} catch (e) {
  fail(e && e.stack ? e.stack : String(e));
}
await browser.close();
if (bad.length) { console.log('offline-file: FAIL\n' + bad.join('\n')); process.exit(1); }
console.log('offline-file: OK');
