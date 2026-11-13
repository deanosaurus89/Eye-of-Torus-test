// 2026.0.59: angle vertex stays fixed while the radius is dragged, both legs stay, the arc
// stays on the edge after an orbit, and constructed features do not show "0 pts".
// Does not touch model-lock baselines.
// node e2e/release059-check.mjs [URL|-] [--shots dir]
import { chromium } from 'playwright';
import { requireFixture } from './fixture-path.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const shotAt = argv.indexOf('--shots');
const shotDir = shotAt >= 0 ? argv[shotAt + 1] : '';
const args = argv.filter((a, i) => a !== '--shots' && (shotAt < 0 || i !== shotAt + 1) && !a.startsWith('--'));
let BASE = args[0] && args[0] !== '-' ? args[0] : null, srv = null;
if (!BASE) { BASE = 'http://localhost:8790/'; srv = spawn('npx', ['serve', '-l', '8790', 'dist'], { stdio: 'ignore' }); await sleep(2500); }
if (shotDir) mkdirSync(shotDir, { recursive: true });
const STL = requireFixture('beispielteil.stl.gz');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fail = (m) => { console.error('FEHLER:', m); process.exitCode = 1; };
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'nodemo');
await sleep(800);
await page.setInputFiles('#file', STL);
await page.waitForSelector('#unit-dlg', { timeout: 180000 });
await page.click('#unit-dlg [data-ok]');
await sleep(2000);

const setup = await page.evaluate(async () => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
  const add = (type, fit, extra = {}) => {
    const f = { id: S.nextId++, name: type + ' ' + S.nextId, type, measured: { ...Z, type, ...fit }, pointCount: extra.pointCount ?? 0, method: extra.method ?? 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0), ...extra };
    S.features.push(f); S.typeCount[type] = (S.typeCount[type] ?? 0) + 1; return f;
  };
  const top = add('Ebene', { center: [24, 2, 0], normal: [0, 0, 1] });
  const side = add('Ebene', { center: [0, -2, 18], normal: [1, 0, 0] });
  S.modelVisible = false;
  S.annot.pts = true;
  A.startConstruct('Winkel', 'an-2');
  A.conPick(top.id); A.conPick(side.id);
  await w(40);
  if (S.preview?.fit?.type !== 'Winkel') return { error: 'no angle preview' };
  A.togglePanel('dialog', false);
  A.togglePanel('tree', false);
  const g0 = A.angleGeom(S.preview.fit, S.mode, [top.measured, side.measured]);
  A.viewer.focus(g0.vertex, 40, [0, 1, 0]);
  A.renderAll();
  await w(40);
  const g = A.angleGeom(S.preview.fit, S.mode, [top.measured, side.measured]);
  const scr = (p) => {
    const v = A.viewer.camera.position.clone().set(p[0], p[1], p[2]).project(A.viewer.camera);
    const r = A.viewer.el.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
  const from = scr(g.label);
  const far = scr([g.label[0] + (g.a[0] + g.leg[0]) * 16, g.label[1] + (g.a[1] + g.leg[1]) * 16, g.label[2] + (g.a[2] + g.leg[2]) * 16]);
  const el = document.querySelector('#labels .lbl[data-fid="-2"]');
  const box = el ? el.getBoundingClientRect() : null;
  return {
    from, far, radius: g.radius, vertex: g.vertex,
    label: box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null,
    top: top.id, side: side.id,
  };
});
if (setup.error || !setup.label) fail(setup.error || 'angle label missing');

const samples = [{ radius: setup.radius, vertex: setup.vertex, center: setup.vertex }];
if (setup.label) await page.mouse.move(setup.label.x, setup.label.y);
await page.mouse.down();
const steps = 12;
for (let i = 1; i <= steps; i++) {
  const x = setup.label.x + (setup.far.x - setup.from.x) * (i / steps);
  const y = setup.label.y + (setup.far.y - setup.from.y) * (i / steps);
  await page.mouse.move(x, y);
  await sleep(30);
  samples.push(await page.evaluate(() => {
    const A = window.__app, S = A.state;
    const parents = S.mode?.refs?.map((id) => S.features.find((f) => f.id === id)?.measured).filter(Boolean);
    const g = A.angleGeom(S.preview.fit, S.mode, parents);
    const legs = A.viewer.prims.children.filter((o) => o.userData.angleRole === 'leg');
    return { radius: S.mode.radius, vertex: g.vertex, normal: g.normal, center: S.preview.fit.center.slice(), legs: legs.length };
  }));
}
await page.mouse.up();

const report = await page.evaluate(async (samples) => {
  const A = window.__app, S = A.state, w = (ms) => new Promise((r) => setTimeout(r, ms));
  const bad = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const v0 = samples[0].vertex;
  let jump = 0;
  for (let i = 1; i < samples.length; i++) {
    jump = Math.max(jump, Math.abs(samples[i].radius - samples[i - 1].radius));
    if (len(sub(samples[i].vertex, v0)) > 1e-3) bad.push('vertex moved');
    if (len(sub(samples[i].center, samples[0].center ?? samples[i].center)) > 1e-3 && samples[i].center && samples[1].center && len(sub(samples[i].center, samples[1].center)) > 1e-3) bad.push('stored center moved');
    if (samples[i].legs < 2) bad.push('legs during drag ' + samples[i].legs);
  }
  const radii = samples.map((s) => s.radius);
  if (!(radii[radii.length - 1] > radii[0] + 4)) bad.push('radius did not grow ' + radii[0] + ' -> ' + radii[radii.length - 1]);
  if (jump > 8) bad.push('radius jumped by ' + jump.toFixed(2) + ' ' + radii.map((r) => Number(r).toFixed(1)).join(','));
  const parents = () => S.features.filter((f) => f.type === 'Ebene').slice(0, 2).map((f) => f.measured);
  const legs = A.viewer.prims.children.filter((o) => o.userData.angleRole === 'leg');
  if (legs.length < 2) bad.push('legs ' + legs.length);
  for (const leg of legs) {
    const p = leg.geometry.attributes.position.array;
    const span = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]);
    if (!(span > radii[radii.length - 1] + 0.5)) bad.push('leg does not pass the arc ' + span.toFixed(2));
  }
  await A.commitPreview();
  await w(30);
  S.mode = null; S.preview = null;
  const ang = S.features.filter((f) => f.type === 'Winkel').at(-1);
  if (!ang) { bad.push('angle not created'); return { out: bad }; }
  const pair = parents();
  A.viewer.focus(v0, 36, [0.35, 0.85, 0.25]);
  A.renderAll();
  const after = A.angleGeom(ang.measured, ang.ang, pair);
  if (len(sub(after.vertex, v0)) > 1e-2) bad.push('orbit detached the vertex ' + len(sub(after.vertex, v0)));
  const onTop = Math.abs(dot(sub(after.vertex, pair[0].center), pair[0].normal));
  const onSide = Math.abs(dot(sub(after.vertex, pair[1].center), pair[1].normal));
  if (onTop > 1e-3 || onSide > 1e-3) bad.push('vertex left the edge');
  const arc = A.viewer.prims.children.find((o) => o.userData.angleRole === 'arc');
  if (!arc) bad.push('arc missing after orbit');
  else if (len(sub(arc.userData.angleVertex, v0)) > 1e-2) bad.push('drawn arc left the edge');
  if (A.viewer.prims.children.filter((o) => o.userData.angleRole === 'leg').length < 2) bad.push('legs after orbit');
  ang.ang = { ...ang.ang, variant: 'supplement', supplement: true };
  A.renderAll();
  const supp = A.angleGeom(ang.measured, ang.ang, pair);
  if (Math.abs(supp.sweep * 180 / Math.PI - 90) > 2) bad.push('supplement sweep ' + (supp.sweep * 180 / Math.PI).toFixed(2));
  if (len(sub(supp.vertex, v0)) > 1e-2) bad.push('supplement moved the vertex');
  const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
  const cyl = { id: S.nextId++, name: 'Zylinder ' + S.nextId, type: 'Zylinder', measured: { ...Z, type: 'Zylinder', center: [10, 0, 6], normal: [0, 0, 1], direction: [0, 0, 1], radius: 4, diameter: 8, length: 12 }, pointCount: 0, method: 'Konstruiert', color: 0x1565c0, indices: new Uint32Array(0) };
  S.features.push(cyl);
  A.startConstruct('Linie', 'ln-axis');
  A.conPick(cyl.id);
  await w(20);
  await A.commitPreview();
  await w(20);
  S.mode = null; S.preview = null;
  const measured = { id: S.nextId++, name: 'Ebene m', type: 'Ebene', measured: { ...Z, type: 'Ebene', center: [8, 8, 0], normal: [0, 0, 1] }, pointCount: 42, method: 'Klick', color: 0x2e7d32, indices: new Uint32Array(0) };
  const fitted = { id: S.nextId++, name: 'Ebene fit', type: 'Ebene', measured: { ...Z, type: 'Ebene', center: [1, 1, 1], normal: [0, 0, 1], n: 3 }, pointCount: 0, method: 'Konstruiert', color: 0xc62828, indices: new Uint32Array(0), cons: { key: 'pl-fit', refs: [], params: {} } };
  S.features.push(measured, fitted);
  S.annot.pts = true;
  A.renderAll();
  const texts = [...document.querySelectorAll('#labels .lbl')].map((el) => el.innerText.replace(/\s+/g, ' '));
  if (texts.some((t) => /(?:^|\s)0 pts/.test(t))) bad.push('0 pts in ' + texts.join(' | '));
  const textOf = (id) => document.querySelector(`#labels .lbl[data-fid="${id}"]`)?.innerText ?? '';
  if (/pts/.test(textOf(ang.id))) bad.push('angle label has pts: ' + textOf(ang.id));
  const line = S.features.filter((f) => f.type === 'Linie').at(-1);
  if (line && /pts/.test(textOf(line.id))) bad.push('axis line label has pts: ' + textOf(line.id));
  if (!/3 pts/.test(textOf(fitted.id))) bad.push('point-fit label missing count: ' + textOf(fitted.id));
  if (!/42 pts/.test(textOf(measured.id))) bad.push('measured label missing count: ' + textOf(measured.id));
  return { out: bad };
}, samples);

if (report.out?.length) fail(report.out.join(' | '));
else console.log('release059: vertex, drag, legs, orbit, pts');

const shot = async (name, fn) => {
  if (!shotDir) return;
  if (fn) await page.evaluate(fn);
  await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); });
  await sleep(200);
  await page.screenshot({ path: `${shotDir}/${name}.png` });
};
await shot('angle-before-drag', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  const planes = S.features.filter((f) => f.type === 'Ebene');
  S.mode = null; S.preview = null;
  S.modelVisible = false;
  ang.ang = { ...ang.ang, variant: 'acute', supplement: false, radius: 12, along: 0.5 };
  for (const g of S.features) S.hidden.add(g.id);
  S.hidden.delete(ang.id);
  S.hidden.delete(planes[0].id); S.hidden.delete(planes[1].id);
  A.viewer.focus(ang.measured.center, 32, [0, 1, 0]);
  S.sel = [ang.id];
  A.renderAll();
});
await shot('angle-after-drag', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  ang.ang = { ...ang.ang, radius: Math.max(28, (ang.ang.radius ?? 12) ) };
  A.renderAll();
});
await shot('angle-after-orbit', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  A.viewer.focus(ang.measured.center, 34, [0.45, 0.75, 0.35]);
  A.renderAll();
});
await shot('angle-supplement', () => {
  const A = window.__app, S = A.state;
  const ang = S.features.find((f) => f.type === 'Winkel');
  ang.ang = { ...ang.ang, variant: 'supplement', supplement: true };
  A.viewer.focus(ang.measured.center, 32, [0, 1, 0]);
  A.renderAll();
});
await shot('labels-without-pts', () => {
  const A = window.__app, S = A.state;
  S.annot.pts = true;
  for (const g of S.features) S.hidden.delete(g.id);
  const ang = S.features.find((f) => f.type === 'Winkel');
  A.viewer.focus(ang.measured.center, 50, [0.2, 0.9, 0.3]);
  A.renderAll();
});

if (errors.length) fail('page errors ' + errors.join(' | '));
await browser.close();
srv?.kill();
console.log(process.exitCode ? 'release059: FEHLER' : 'release059: OK');
