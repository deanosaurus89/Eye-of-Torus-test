// Screenshots for the German quickstart. Real UI, written as small WebP under public/docs.
// node e2e/quickstart-shots.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';

const PORT = 8820;
const OUT = 'public/docs';
mkdirSync(OUT, { recursive: true });
const srv = spawn('npx', ['serve', '-l', String(PORT), 'dist'], { stdio: 'ignore' });
await sleep(1500);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page', e));

async function shot(name) {
  const png = `/tmp/${name}.png`;
  await page.screenshot({ path: png, animations: 'disabled' });
  execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(png)}).convert('RGB')
im.thumbnail((1100, 700), Image.Resampling.LANCZOS)
im.save(${JSON.stringify(OUT + '/' + name + '.webp')}, 'WEBP', quality=62, method=6)
print(${JSON.stringify(name)}, im.size)
`]);
}

try {
  await page.goto('http://127.0.0.1:' + PORT + '/?nodemo');
  await page.waitForSelector('#btn-sample');
  await page.click('#btn-sample');
  await page.waitForSelector('.sample-card[data-key="formdemo"]');
  await page.click('.sample-card[data-key="formdemo"]');
  await page.waitForFunction(() => window.__app.state.data?.triCount > 1000, null, { timeout: 180000 });
  await sleep(600);
  await page.evaluate(() => { window.__app.viewer.view('iso'); window.__app.renderAll(); });
  await sleep(400);
  await shot('qs-ueberblick');

  await page.click('#btn-sample');
  await page.waitForSelector('.sample-card');
  await sleep(300);
  await shot('qs-import');
  await page.click('#sd-close');

  const made = await page.evaluate(async () => {
    const A = window.__app, v = A.viewer;
    const pick = (dir) => { v.view(dir); const r = v.renderer.domElement.getBoundingClientRect(); return v.pick(r.left + r.width / 2, r.top + r.height / 2); };
    A.startFitMode('Ebene');
    const h = pick('+Z');
    if (!h) return 'no hit';
    await A.previewByClick(h);
    if (!A.state.preview) return 'no preview';
    await A.commitPreview();
    const f = A.state.features.at(-1);
    A.state.usedPts.add(f.id);
    A.state.sel = [f.id];
    A.renderAll();
    return f.name + ' ' + f.pointCount;
  });
  console.log('feature', made);
  await sleep(400);
  await shot('qs-merkmal');

  const con = await page.evaluate(async () => {
    const A = window.__app;
    const plane = A.state.features.find((f) => f.type === 'Ebene');
    if (!plane) return 'no plane';
    A.startFitMode('Ebene');
    A.viewer.view('+X');
    const r = A.viewer.renderer.domElement.getBoundingClientRect();
    const h = A.viewer.pick(r.left + r.width / 2, r.top + r.height / 2);
    if (h) { await A.previewByClick(h); if (A.state.preview) await A.commitPreview(); }
    const planes = A.state.features.filter((f) => f.type === 'Ebene');
    if (planes.length < 2) return 'only ' + planes.length;
    A.startConstruct('Punkt', 'pt-mid');
    A.conPick(planes[0].id);
    A.conPick(planes[1].id);
    await A.commitPreview();
    A.renderAll();
    return A.state.features.at(-1).name;
  });
  console.log('construct', con);
  await sleep(400);
  await shot('qs-konstruktion');

  const dist = await page.evaluate(async () => {
    const A = window.__app;
    const planes = A.state.features.filter((f) => f.type === 'Ebene');
    if (planes.length < 2) return 'no pair';
    A.state.sel = planes.slice(0, 2).map((f) => f.id);
    A.startDistanceMode();
    if (!A.state.preview) return 'no distance preview';
    await A.commitPreview();
    A.viewer.view('iso');
    A.state.sel = [A.state.features.at(-1).id];
    A.renderAll();
    return A.state.features.at(-1).name;
  });
  console.log('distance', dist);
  await sleep(400);
  await shot('qs-abstand');

  await page.evaluate(() => {
    const A = window.__app;
    A.setBackHide(true);
    A.setSection({ mode: 'plane', axis: 'Z', t: 0.55, flip: false });
    A.renderAll();
  });
  await page.click('#view-gear .vg-btn');
  await sleep(300);
  await shot('qs-ansicht');
  await page.evaluate(() => { window.__app.setBackHide(false); window.__app.resetSection(); });

  await page.evaluate(() => {
    const A = window.__app;
    const f = A.state.features.find((x) => x.type === 'Ebene');
    A.addControl('Form', f.id);
    const c = A.state.controls.at(-1);
    c.tolUp = 0.2;
    A.state.sel = [f.id];
    A.state.selControl = c.id;
    A.showProperties(f);
    A.renderAll();
  });
  await sleep(400);
  await shot('qs-toleranz');
  console.log('shots ok');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
await browser.close();
srv.kill();
