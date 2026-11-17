// User-facing text is English. Comments may stay German. Internal feature and control keys stay German.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALLOW = [
  'Freiformfläche', 'Parallelität', 'Rechtwinkligkeit', 'Konzentrizität', 'Koaxialität', 'Gesamtrundlauf',
  'Rohrdurchmesser', 'Kegelwinkel', 'Durchmesser', 'Linienzug', 'Übergang', 'Langloch', 'Profil (Bezug)',
  'Geradheit Achse', 'Geradheit', 'Symmetrie', 'Rundlauf', 'Neigung', 'Teilung', 'Benutzer', 'Vorschlag',
  'Tangente', 'Kante', 'Zylinder', 'Ebene', 'Kreis', 'Kegel', 'Kugel', 'Torus', 'Punkt', 'Linie', 'Abstand',
  'Winkelwert', 'Winkel 180', 'Winkel 360', 'Winkel X', 'Winkel Y', 'Winkel Z', 'Winkel', 'Länge', 'Breite',
  'Klick', 'Pinsel', 'Konstruiert', 'Anker', 'Abgeleitet', 'aus CAD', 'aus Soll', 'Std.-Abw.', 'Rohrradius',
  'Abstand 3D', 'Abstand X', 'Abstand Y', 'Abstand Z',
].sort((a, b) => b.length - a.length);

const WORDS = [
  'schnittebene', 'schnittbox', 'ausblenden', 'zurücksetzen', 'seite tauschen', 'rückseiten', 'rückseite',
  'gespeichert', 'mindestens', 'fehlgeschlagen', 'unbekannt', 'wiederhergestellt', 'dateiformat', 'überblick',
  'veröffentlich', 'beispielteile', 'datenobjekte', 'referenzobjekte', 'prüfmerkmal', 'neues projekt',
  'automatisch', 'antippen', 'beschneiden', 'exportieren', 'messkreise', 'formabw', 'lageabw', 'innenansicht',
  'kurzanleitung', 'doppelklick', 'insel rechteck', 'cad laden', 'projektversion', 'boolesche', 'rotationsfläche',
  'extrusionsfläche', 'offsetfläche', 'ausgleichsebene', 'schrittliste', 'training beenden',
];

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(ts|html|md|json)$/.test(name)) acc.push(p);
  }
  return acc;
}

/** Drop comments. Strings stay, including a // that sits inside one. */
function stripComments(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === q) { j++; break; }
        j++;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function literals(src: string): string[] {
  const out: string[] = [];
  const re = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out.push(m[1].slice(1, -1));
  return out;
}

function scrub(text: string): string {
  let s = text;
  for (const key of ALLOW) s = s.split(key).join(' ');
  return s;
}

describe('English UI text', () => {
  const files = [
    ...walk('src'),
    'index.html',
    'README.md',
    ...walk('docs'),
    ...walk('public'),
  ];

  it('has no German wording in UI strings', () => {
    const hits: string[] = [];
    for (const file of files) {
      const raw = readFileSync(file, 'utf8');
      const body = file.endsWith('.ts') ? stripComments(raw) : raw;
      const chunks = file.endsWith('.ts') ? literals(body) : [body];
      chunks.forEach((chunk, n) => {
        const text = scrub(chunk);
        if (/[äöüÄÖÜß]/.test(text)) hits.push(`${file}#${n}: umlaut in ${chunk.slice(0, 120)}`);
        const low = text.toLowerCase();
        for (const w of WORDS) if (low.includes(w)) hits.push(`${file}#${n}: “${w}” in ${chunk.slice(0, 120)}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
