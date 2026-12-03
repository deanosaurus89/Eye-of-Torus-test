// UI module: viewnav
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt } from '../i18n';


import type { FeatureView } from './types';
import { MW } from './mw';


// ------------------------------------------------------------------ Zentrieren
MW.featureRadius = function featureRadius(f: FeatureView): number {
  const m = MW.shownFit(f)!; if (!m) return 2;
  if (f.type === 'Abstand') return Math.max(m.distance! / 2, 1);
  const P = MW.featPoints(f.id);
  if (P && P.length) { let r = 0; for (const q of P) r = Math.max(r, Math.hypot(q[0] - m.center[0], q[1] - m.center[1], q[2] - m.center[2])); return r; }
  return Math.max(m.radius ?? 0, (m.length ?? 0) / 2, 2);
}

/** Kamera auf Merkmal (id) bzw. gesamtes Modell (null) zentrieren; ohne Argument: Auswahl. */
/** Blickrichtung zum Zentrieren: Kamera auf der Vorderseite (+Normale), Blick entlang −Normale. Achsen ohne Vorzeichen
 *  (Zylinder, Kegel, Linie, Torus): Seite, die der aktuellen Ansicht am nächsten liegt. Abstand: senkrecht zur Maßlinie. */
MW.viewDir = function viewDir(f: FeatureView): [number, number, number] | undefined {
  const m = MW.shownFit(f)!; if (!m) return undefined; let n = (f.aux?.plane.normal ?? f.soll?.aux?.plane.normal ?? m.normal) as [number, number, number];
  if (f.type === 'Abstand' || f.type === 'Punkt' || f.type === 'Kugel' || f.type === 'Freiformfläche') return undefined;
  if (['Zylinder', 'Kegel', 'Linie', 'Torus'].includes(f.type) && !f.aux) {
    const c = MW.viewer.getCamera(); const v = [c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2]];
    if (n[0] * v[0] + n[1] * v[1] + n[2] * v[2] < 0) n = [-n[0], -n[1], -n[2]];
    if (f.type === 'Linie') { // Linie: Blick senkrecht zur Linie
      const d = m.direction!; const k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; const w = [v[0] - k * d[0], v[1] - k * d[1], v[2] - k * d[2]];
      return Math.hypot(...w) > 1e-6 ? (w as [number, number, number]) : undefined; }
  }
  return n;
}

MW.centerOn = function centerOn(id?: number | null) {
  const fid = id === undefined ? MW.state.sel[0] ?? null : id;
  const f = MW.state.features.find((x) => x.id === fid);
  if (!f) { MW.viewer.view('fit'); MW.status(tt('Model centered.')); return; }
  const cf = MW.shownFit(f); if (!cf) { MW.viewer.view('fit'); return; }
  MW.viewer.focus(cf.center as [number, number, number], MW.featureRadius(f), MW.viewDir(f));
  MW.status(tt('{0} centered (view along −normal).', f.name));
}
