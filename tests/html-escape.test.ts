// 2026.0.65: a user-controlled field interpolated into HTML must go through esc().
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esc, safeName } from '../src/core/html';
import { MESH_BYTE_CAP, meshTooLarge } from '../src/core/importlimit';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** Property access or MW.nameOf(...) dropped straight into an HTML template. */
const RAW = /^(?:[A-Za-z_$][\w$]*(?:\??\.)?)+(?:name|label|datum|description|message|source|error|reason)$|^MW\.nameOf\(/;

function rawInterpolations(src: string): string[] {
  const hits: string[] = [];
  const scan = (from: number, end: number, parentHasTag: boolean): number => {
    let i = from;
    while (i < end) {
      if (src[i] !== '`' || src[i - 1] === '\\') { i++; continue; }
      let j = i + 1;
      const spans: string[] = [];
      let hasTag = parentHasTag;
      while (j < end) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') break;
        if (src[j] === '<') hasTag = true;
        if (src[j] === '$' && src[j + 1] === '{') {
          let depth = 1;
          let k = j + 2;
          const start = k;
          while (k < end && depth) {
            if (src[k] === '{') depth++;
            else if (src[k] === '}') depth--;
            if (depth) k++;
          }
          spans.push(src.slice(start, k).trim());
          scan(start, k, hasTag);
          j = k + 1;
          continue;
        }
        j++;
      }
      if (hasTag) {
        for (const expr of spans) {
          if (expr.includes('esc(')) continue;
          const norm = expr.replace(/!\./g, '.');
          if (RAW.test(norm) || /^MW\.nameOf\(/.test(expr)) hits.push(expr.slice(0, 160));
        }
      }
      i = j + 1;
    }
    return i;
  };
  scan(0, src.length, false);
  return hits;
}

describe('2026.0.65 HTML escaping', () => {
  it('escapes markup and strips it from stored names', () => {
    expect(esc('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(esc('"quoted" & co')).toBe('&quot;quoted&quot; &amp; co');
    expect(safeName('Plane <b>1</b>', 'Feature')).toBe('Plane b1/b');
    expect(safeName('   ', 'mesh')).toBe('mesh');
  });

  it('rejects an unescaped name, label or MW.nameOf inside an HTML template', () => {
    const hits: string[] = [];
    for (const file of walk('src')) {
      for (const expr of rawInterpolations(readFileSync(file, 'utf8'))) hits.push(`${file}: ${expr}`);
    }
    expect(hits).toEqual([]);
  });
});

describe('2026.0.65 uncompressed mesh cap', () => {
  it('uses one ceiling for a raw mesh and for an unpacked gzip or zip entry', () => {
    expect(MESH_BYTE_CAP).toBe(256 * 1024 * 1024);
    expect(meshTooLarge(20 * 1024 * 1024)).toBeNull();
    expect(meshTooLarge(MESH_BYTE_CAP)).toBeNull();
    expect(meshTooLarge(MESH_BYTE_CAP + 1)).toMatch(/256 MB/);
  });
});
