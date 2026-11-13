/** Escape text that is interpolated into HTML. */
export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strip markup and control characters from a name before it is stored.
 * esc() still runs at display time; this stops a saved name from carrying tags.
 */
export function safeName(s: string | null | undefined, fallback = ''): string {
  const t = String(s ?? '')
    .replace(/[\u0000-\u001F\u007F<>`"'&]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t.slice(0, 200) || fallback;
}
