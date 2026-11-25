import { describe, expect, it } from 'vitest';
import { quickstartHtml } from '../src/quickstart';

describe('2026.0.70 quickstart', () => {
  it('has the eight English chapters, local images, and no external address', () => {
    const html = quickstartHtml(false);
    for (const id of ['qs-1', 'qs-2', 'qs-3', 'qs-4', 'qs-5', 'qs-6', 'qs-7', 'qs-8']) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('id="qs-9"');
    expect(html).toContain('Recognised:');
    expect(html).toContain('Hide back faces');
    expect(html).not.toContain('Section plane');
    expect(html).toContain('docs/qs-ueberblick.webp');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toContain('Nothing is uploaded');
    const first = quickstartHtml(true);
    expect(first).toContain('id="qs-nomore"');
  });
});
