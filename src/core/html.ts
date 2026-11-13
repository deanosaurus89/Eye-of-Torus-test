/** Escape text for HTML body or attribute values (XSS-safe interpolation into innerHTML). */
export function esc(s: string | number | null | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strip markup / control characters from user- or project-supplied display names
 * before they are stored. Complements esc() so a missed template cannot run script.
 */
export function safeName(s: string | null | undefined, fallback = ''): string {
  const t = String(s ?? '')
    .replace(/[\u0000-\u001F\u007F<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t.slice(0, 200) || fallback;
}
